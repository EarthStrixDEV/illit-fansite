// Public Photos reads. `loadPhotosPage` and `loadPhotoFilters` take any Drizzle Postgres database, so tests run them
// on PGlite as `site_app` (RLS applies). The /photo page reads them through `cachedRead` (a tagged guest read) and
// /api/photos reads the same loader through `withUser(null, ...)`.
// The explicit `published` filters repeat what RLS already guarantees, so the query is right on any connection.
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import { albums, media, members, photos, siteSettings } from "../db/schema";
import { safeColor, safeHttpUrl } from "../members/public-view";
import type { ReadDb } from "../members/public-queries";
import { validHex } from "../music/public-view";
import { ALBUM_TYPES, type AlbumType } from "../music/types";
import {
  cursorScope,
  decodeCursor,
  encodeCursor,
  type CursorKey,
} from "./public-cursor";
import type {
  PhotoFilterAlbum,
  PhotoFilterMember,
  PhotoFilters,
  PhotoItem,
  PhotosPage,
} from "./public-types";
import {
  photoLayoutFromSetting,
  PHOTO_KINDS,
  type PhotoKind,
  type PhotoLayout,
} from "./types";

/** The cursor was malformed, tampered with, or issued for other filters. */
export class InvalidCursorError extends Error {
  constructor() {
    super("Invalid cursor");
  }
}

const MAX_LIMIT = 300;
const EMPTY_PAGE: PhotosPage = { items: [], nextCursor: null };

const isKind = (value: string | null): value is PhotoKind =>
  value !== null && (PHOTO_KINDS as readonly string[]).includes(value);
const isAlbumType = (value: string): value is AlbumType =>
  (ALBUM_TYPES as readonly string[]).includes(value);

/** Microsecond-exact text of `created_at`: a JS Date would round it and break "after this row" comparisons. */
const createdAtKey = sql<string>`to_char(${photos.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** The list order, the same as `photos_order_idx`. */
const listOrder = [
  asc(photos.sortOrder),
  sql`${photos.takenOn} desc nulls last`,
  desc(photos.createdAt),
  desc(photos.id),
];

/** Rows after `key` in the list order (keyset paging: stable while photos are added or removed). */
function after(key: CursorKey): SQL {
  const created = sql`${key.createdAt}::timestamptz`;
  // Newest first with undated photos last: after a dated photo come earlier dates and then undated ones.
  const laterDate =
    key.takenOn === null
      ? sql`false`
      : sql`(${photos.takenOn} < ${key.takenOn}::date or ${photos.takenOn} is null)`;
  const sameDate =
    key.takenOn === null
      ? sql`${photos.takenOn} is null`
      : sql`${photos.takenOn} = ${key.takenOn}::date`;
  return sql`(
    ${photos.sortOrder} > ${key.sortOrder}
    or (${photos.sortOrder} = ${key.sortOrder} and (
      ${laterDate}
      or (${sameDate} and (
        ${photos.createdAt} < ${created}
        or (${photos.createdAt} = ${created} and ${photos.id} < ${key.id}::uuid)
      ))
    ))
  )`;
}

/**
 * One page of visible photos in list order. `album` and `member` are slugs; a slug nobody has gives an empty page.
 * Visible means: the photo is published and RLS shows its media (licensed and in use). Throws `InvalidCursorError`
 * for a cursor that does not belong to these filters.
 */
export async function loadPhotosPage(
  db: ReadDb,
  opts: {
    album: string | null;
    member: string | null;
    cursor: string | null;
    limit: number;
  },
): Promise<PhotosPage> {
  const limit = Math.min(Math.max(1, Math.floor(opts.limit)), MAX_LIMIT);
  const scope = cursorScope(opts.album, opts.member);
  const key = opts.cursor ? decodeCursor(opts.cursor, scope) : null;
  if (opts.cursor && !key) throw new InvalidCursorError();

  let memberId: string | null = null;
  if (opts.member) {
    const [row] = await db
      .select({ id: members.id })
      .from(members)
      .where(
        and(eq(members.slug, opts.member), eq(members.status, "published")),
      )
      .limit(1);
    if (!row) return EMPTY_PAGE;
    memberId = row.id;
  }

  const rows = await db
    .select({
      id: photos.id,
      caption: photos.caption,
      kind: photos.kind,
      takenOn: photos.takenOn,
      sortOrder: photos.sortOrder,
      createdAtKey,
      memberIds: photos.memberIds,
      albumSlug: albums.slug,
      url: media.url,
      width: media.width,
      height: media.height,
      alt: media.alt,
      credit: media.credit,
      sourceUrl: media.sourceUrl,
    })
    .from(photos)
    .innerJoin(media, eq(media.id, photos.mediaId))
    .leftJoin(
      albums,
      and(eq(albums.id, photos.albumId), eq(albums.status, "published")),
    )
    .where(
      and(
        eq(photos.status, "published"),
        opts.album ? eq(albums.slug, opts.album) : undefined,
        memberId
          ? sql`${photos.memberIds} @> array[${memberId}::uuid]`
          : undefined,
        key ? after(key) : undefined,
      ),
    )
    .orderBy(...listOrder)
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last
      ? encodeCursor(
          {
            sortOrder: last.sortOrder,
            takenOn: last.takenOn,
            createdAt: last.createdAtKey,
            id: last.id,
          },
          scope,
        )
      : null;

  // Member slugs: only published members, in member order. Draft members' ids are dropped.
  const ids = [...new Set(page.flatMap((r) => r.memberIds))];
  const memberRows = ids.length
    ? await db
        .select({ id: members.id, slug: members.slug })
        .from(members)
        .where(and(inArray(members.id, ids), eq(members.status, "published")))
        .orderBy(asc(members.sortOrder), asc(members.stageName))
    : [];
  const rank = new Map(memberRows.map((m, i) => [m.id, i]));
  const slugOf = new Map(memberRows.map((m) => [m.id, m.slug]));

  const items = page.flatMap((row) => {
    const url = safeHttpUrl(row.url);
    if (!url) return [];
    const item: PhotoItem = {
      id: row.id,
      url,
      width: row.width,
      height: row.height,
      alt: row.alt?.trim() || null,
      caption: row.caption?.trim() || null,
      credit: row.credit,
      sourceUrl: safeHttpUrl(row.sourceUrl),
      kind: isKind(row.kind) ? row.kind : null,
      takenOn: row.takenOn,
      albumSlug: row.albumSlug,
      memberSlugs: row.memberIds
        .filter((id) => rank.has(id))
        .sort((a, b) => rank.get(a)! - rank.get(b)!)
        .map((id) => slugOf.get(id)!),
    };
    return [item];
  });
  return { items, nextCursor };
}

// Drizzle leaves columns unqualified in a one-table select, so the correlated counts name their tables themselves.
const visibleCount = (condition: SQL) =>
  sql<number>`(select count(*)::int from photos p inner join media m on m.id = p.media_id where p.status = 'published' and ${condition})`;

/** Published members and eras that have visible photos, with counts, and the overall count. */
export async function loadPhotoFilters(db: ReadDb): Promise<PhotoFilters> {
  const [memberRows, albumRows, totals] = await Promise.all([
    db
      .select({
        slug: members.slug,
        stageName: members.stageName,
        colorHex: members.colorHex,
        count: visibleCount(sql`p.member_ids @> array["members"."id"]`),
      })
      .from(members)
      .where(eq(members.status, "published"))
      .orderBy(asc(members.sortOrder), asc(members.stageName)),
    db
      .select({
        slug: albums.slug,
        title: albums.title,
        albumType: albums.albumType,
        releaseDate: albums.releaseDate,
        themeFrom: albums.themeFrom,
        themeTo: albums.themeTo,
        count: visibleCount(sql`p.album_id = "albums"."id"`),
      })
      .from(albums)
      .where(eq(albums.status, "published"))
      // Newest release first, undated last, then by title so the order never flickers.
      .orderBy(sql`${albums.releaseDate} desc nulls last`, asc(albums.title)),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(photos)
      .innerJoin(media, eq(media.id, photos.mediaId))
      .where(eq(photos.status, "published")),
  ]);

  const membersOut: PhotoFilterMember[] = memberRows
    .filter((m) => m.count > 0)
    .map((m) => ({ ...m, colorHex: safeColor(m.colorHex) }));
  const albumsOut = albumRows.flatMap((a) => {
    if (a.count === 0 || !isAlbumType(a.albumType)) return [];
    const album: PhotoFilterAlbum = {
      ...a,
      albumType: a.albumType,
      themeFrom: validHex(a.themeFrom),
      themeTo: validHex(a.themeTo),
    };
    return [album];
  });
  return {
    members: membersOut,
    albums: albumsOut,
    total: totals[0]?.total ?? 0,
  };
}

/** The site's default layout (`site_settings.photo_layout`); anything unusable gives the built-in default. */
export async function loadPhotoLayout(db: ReadDb): Promise<PhotoLayout> {
  const [row] = await db
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.key, "photo_layout"))
    .limit(1);
  return photoLayoutFromSetting(row?.value);
}

// ---------- The /photo page ----------
// Every read carries all four tags: a photo, member, release or setting save refreshes the page.
const TAGS = [TAG.photos, TAG.settings, TAG.members, TAG.music];

export const getPhotoFilters = cachedRead(
  "photos:filters",
  TAGS,
  loadPhotoFilters,
  { members: [], albums: [], total: 0 } as PhotoFilters,
);

export const getPhotoLayout = cachedRead(
  "photos:layout",
  TAGS,
  loadPhotoLayout,
  "mosaic" as PhotoLayout,
);

/** The first page for a view. Arguments are plain values because they become part of the cache key. */
export const getFirstPhotos = cachedRead(
  "photos:first",
  TAGS,
  (db, album: string | null, member: string | null, limit: number) =>
    loadPhotosPage(db, { album, member, cursor: null, limit }),
  EMPTY_PAGE,
);
