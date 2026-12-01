// Public About read. `readAbout` takes any Drizzle Postgres database, so tests run it on PGlite as `site_app`
// (RLS applies). On the site it runs through `cachedRead`, which is a tagged guest read.
// The explicit `published` filters repeat what RLS already guarantees, so the query is right on any connection.
import { and, asc, count, eq, isNotNull } from "drizzle-orm";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import { albums, members, pages, tracks } from "../db/schema";
import type { ReadDb } from "../members/public-queries";
import { ALBUM_TYPES, type AlbumType } from "../music/types";
import { readSchedule } from "../schedule/public-queries";
import {
  EMPTY_ABOUT,
  type AboutData,
  type AboutPage,
  type AboutRelease,
} from "./public-types";

const isAlbumType = (value: string): value is AlbumType =>
  (ALBUM_TYPES as readonly string[]).includes(value);

async function readPage(db: ReadDb): Promise<AboutPage | null> {
  const [row] = await db
    .select({ title: pages.title, bodyMd: pages.bodyMd })
    .from(pages)
    .where(and(eq(pages.slug, "about"), eq(pages.status, "published")))
    .limit(1);
  return row ?? null;
}

async function readMemberCount(db: ReadDb): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(members)
    .where(eq(members.status, "published"));
  return row?.n ?? 0;
}

/** Published releases that have a date (an undated one has no place on a timeline), each with its first title track. */
async function readReleases(db: ReadDb): Promise<AboutRelease[]> {
  const rows = await db
    .select({
      slug: albums.slug,
      title: albums.title,
      albumType: albums.albumType,
      releaseDate: albums.releaseDate,
      leadTrack: tracks.title,
    })
    .from(albums)
    .leftJoin(
      tracks,
      and(eq(tracks.albumId, albums.id), eq(tracks.isTitleTrack, true)),
    )
    .where(and(eq(albums.status, "published"), isNotNull(albums.releaseDate)))
    .orderBy(asc(albums.releaseDate), asc(albums.title), asc(tracks.trackNo));

  const seen = new Set<string>();
  return rows.flatMap((row) => {
    if (seen.has(row.slug)) return []; // a second title track: keep the first
    seen.add(row.slug);
    if (!row.releaseDate || !isAlbumType(row.albumType)) return [];
    return [
      {
        slug: row.slug,
        title: row.title,
        albumType: row.albumType,
        releaseDate: row.releaseDate,
        leadTrack: row.leadTrack,
      },
    ];
  });
}

/** Published events that were not cancelled: a cancelled stop did not happen, so it is no part of the story. */
async function readEvents(db: ReadDb): Promise<AboutData["events"]> {
  return (await readSchedule(db)).flatMap((e) =>
    e.isCancelled
      ? []
      : [
          {
            id: e.id,
            title: e.title,
            eventType: e.eventType,
            city: e.city,
            sourceUrl: e.sourceUrl,
            shows: e.shows,
            timeUnknown: e.timeUnknown,
            timeZone: e.timeZone,
          },
        ],
  );
}

export async function readAbout(db: ReadDb): Promise<AboutData> {
  const [page, memberCount, releases, events] = await Promise.all([
    readPage(db),
    readMemberCount(db),
    readReleases(db),
    readEvents(db),
  ]);
  return { page, memberCount, releases, events };
}

/**
 * The /about page. Refreshes when its page, a member, a release, an event or a setting is saved
 * (the CMS revalidates those tags).
 */
export const getAbout = cachedRead(
  "about:all",
  [TAG.pages, TAG.settings, TAG.music, TAG.events, TAG.members],
  readAbout,
  EMPTY_ABOUT,
);
