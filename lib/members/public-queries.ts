// Public Members reads. The `read*` functions take any Drizzle Postgres database, so tests run them on PGlite
// as `site_app` (RLS applies). On the site they run through `cachedRead`, which is a tagged guest read.
// The explicit `published` filters repeat what RLS already guarantees, so the query is right on any connection.
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import {
  albums,
  media,
  memberFacts,
  members,
  photos,
  posts,
  trackMembers,
  tracks,
} from "../db/schema";
import type * as schema from "../db/schema";
import type {
  MemberImage,
  MemberProfile,
  MemberSummary,
} from "./public-types";
import { safeColor, safeHttpUrl } from "./public-view";

export type ReadDb = PgDatabase<PgQueryResultHKT, typeof schema>;

type ImageCols = {
  url: string | null;
  alt: string | null;
  credit: string | null;
  width: number | null;
  height: number | null;
};

/** Null when the media row is hidden by RLS (unlicensed or unused), which a left join returns as nulls. */
function toImage(cols: ImageCols, fallbackAlt: string): MemberImage | null {
  const url = safeHttpUrl(cols.url);
  if (!url || !cols.credit) return null;
  return {
    url,
    alt: cols.alt?.trim() || fallbackAlt,
    credit: cols.credit,
    width: cols.width,
    height: cols.height,
  };
}

const summaryCols = {
  id: members.id,
  slug: members.slug,
  stageName: members.stageName,
  nameNative: members.nameNative,
  colorHex: members.colorHex,
  birthDate: members.birthDate,
  nationality: members.nationality,
  position: members.position,
  avatarUrl: media.url,
  avatarAlt: media.alt,
  avatarCredit: media.credit,
  avatarWidth: media.width,
  avatarHeight: media.height,
  fact: sql<string | null>`(
    select ${memberFacts.value} from ${memberFacts}
    where ${memberFacts.memberId} = ${members.id}
    order by ${memberFacts.sortOrder}, ${memberFacts.id} limit 1
  )`,
};

type SummaryRow = {
  slug: string;
  stageName: string;
  nameNative: string | null;
  colorHex: string;
  birthDate: string | null;
  nationality: string | null;
  position: string[] | null;
  avatarUrl: string | null;
  avatarAlt: string | null;
  avatarCredit: string | null;
  avatarWidth: number | null;
  avatarHeight: number | null;
  fact: string | null;
};

function toSummary(row: SummaryRow): MemberSummary {
  return {
    slug: row.slug,
    stageName: row.stageName,
    nameNative: row.nameNative,
    colorHex: safeColor(row.colorHex),
    birthDate: row.birthDate,
    nationality: row.nationality,
    positions: row.position ?? [],
    avatar: toImage(
      {
        url: row.avatarUrl,
        alt: row.avatarAlt,
        credit: row.avatarCredit,
        width: row.avatarWidth,
        height: row.avatarHeight,
      },
      `Photo of ${row.stageName}`,
    ),
    fact: row.fact,
  };
}

/** Published members in `sort_order`. */
export async function readMemberList(db: ReadDb): Promise<MemberSummary[]> {
  const rows = await db
    .select(summaryCols)
    .from(members)
    .leftJoin(media, eq(media.id, members.avatarId))
    .where(eq(members.status, "published"))
    .orderBy(asc(members.sortOrder), asc(members.stageName));
  return rows.map(toSummary);
}

export async function readMemberSlugs(db: ReadDb): Promise<string[]> {
  const rows = await db
    .select({ slug: members.slug })
    .from(members)
    .where(eq(members.status, "published"))
    .orderBy(asc(members.sortOrder));
  return rows.map((r) => r.slug);
}

/** One published member with everything the detail page shows, or null for an unknown or unpublished slug. */
export async function readMemberProfile(
  db: ReadDb,
  slug: string,
): Promise<MemberProfile | null> {
  const [row] = await db
    .select({ ...summaryCols, realName: members.realName, bio: members.bio })
    .from(members)
    .leftJoin(media, eq(media.id, members.avatarId))
    .where(and(eq(members.slug, slug), eq(members.status, "published")))
    .limit(1);
  if (!row) return null;

  const [factRows, trackRows, postRows, photoRows] = await Promise.all([
    db
      .select({
        id: memberFacts.id,
        label: memberFacts.label,
        value: memberFacts.value,
        sourceUrl: memberFacts.sourceUrl,
      })
      .from(memberFacts)
      .where(eq(memberFacts.memberId, row.id))
      .orderBy(asc(memberFacts.sortOrder), asc(memberFacts.id)),
    db
      .select({
        id: tracks.id,
        title: tracks.title,
        trackNo: tracks.trackNo,
        isTitleTrack: tracks.isTitleTrack,
        spotifyUrl: tracks.spotifyUrl,
        youtubeUrl: tracks.youtubeUrl,
        albumSlug: albums.slug,
        albumTitle: albums.title,
        albumReleaseDate: albums.releaseDate,
      })
      .from(trackMembers)
      .innerJoin(tracks, eq(tracks.id, trackMembers.trackId))
      .innerJoin(albums, eq(albums.id, tracks.albumId))
      .where(
        and(eq(trackMembers.memberId, row.id), eq(albums.status, "published")),
      )
      .orderBy(desc(albums.releaseDate), asc(tracks.trackNo)),
    db
      .select({
        slug: posts.slug,
        title: posts.title,
        excerpt: posts.excerpt,
        publishedAt: posts.publishedAt,
        readMinutes: posts.readMinutes,
      })
      .from(posts)
      .where(
        and(
          eq(posts.memberId, row.id),
          eq(posts.status, "published"),
          lte(posts.publishedAt, sql`now()`),
        ),
      )
      .orderBy(desc(posts.publishedAt)),
    // Inner join: a photo whose media RLS hides (unlicensed, or not used by published content) drops out.
    db
      .select({
        id: photos.id,
        caption: photos.caption,
        url: media.url,
        alt: media.alt,
        credit: media.credit,
        width: media.width,
        height: media.height,
      })
      .from(photos)
      .innerJoin(media, eq(media.id, photos.mediaId))
      .where(
        and(
          eq(photos.status, "published"),
          sql`${row.id} = any(${photos.memberIds})`,
        ),
      )
      .orderBy(asc(photos.sortOrder), asc(photos.createdAt), asc(photos.id)),
  ]);

  return {
    ...toSummary(row),
    realName: row.realName,
    bio: row.bio,
    facts: factRows.map((f) => ({ ...f, sourceUrl: safeHttpUrl(f.sourceUrl) })),
    tracks: trackRows.map((t) => ({
      ...t,
      spotifyUrl: safeHttpUrl(t.spotifyUrl),
      youtubeUrl: safeHttpUrl(t.youtubeUrl),
    })),
    posts: postRows.flatMap((p) =>
      p.publishedAt
        ? [{ ...p, publishedAt: p.publishedAt.toISOString() }]
        : [],
    ),
    photos: photoRows.flatMap((p) => {
      const image = toImage(p, `Photo of ${row.stageName}`);
      return image ? [{ id: p.id, caption: p.caption, image }] : [];
    }),
  };
}

/** The members list page. Refreshes when any member is saved. */
export const getMemberList = cachedRead(
  "members:list",
  [TAG.members],
  readMemberList,
  [] as MemberSummary[],
);

/**
 * One member's page. The tracks, posts and photos on it come from other tables,
 * so saving any of them refreshes the page too.
 */
export const getMemberProfile = cachedRead(
  "members:detail",
  (slug: string) => [
    TAG.members,
    TAG.member(slug),
    TAG.music,
    TAG.posts,
    TAG.photos,
  ],
  readMemberProfile,
  null as MemberProfile | null,
);

const getSlugs = cachedRead(
  "members:slugs",
  [TAG.members],
  readMemberSlugs,
  [] as string[],
);

/** For `generateStaticParams`. Empty when there is no database (a build or dev server without credentials). */
export async function listMemberSlugs(): Promise<string[]> {
  if (!process.env.DATABASE_URL_APP) return [];
  return getSlugs();
}
