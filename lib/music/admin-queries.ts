// Admin Releases queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one, and a
// nested db.transaction() on that connection would COMMIT it early. So every write here is atomic
// only when the caller runs it in one transaction (withUser does; tests use the same shape). For the
// same reason a write that must be refused returns a status BEFORE it writes anything.
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { albums, media, trackMembers, tracks } from "../db/schema";
import type * as schema from "../db/schema";
import type { AdminAlbum, AdminAlbumSummary, AdminTrack } from "./admin-view";
import type { CreateAlbum, PatchAlbum, TrackInput } from "./admin-schema";
import type { AlbumType } from "./types";

export type ReleasesDb = PgDatabase<PgQueryResultHKT, typeof schema>;

type AlbumRow = typeof albums.$inferSelect;

function toSummary(
  row: AlbumRow,
  coverUrl: string | null,
  trackCount: number,
): AdminAlbumSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    albumType: row.albumType as AlbumType,
    releaseDate: row.releaseDate,
    coverId: row.coverId,
    coverUrl,
    description: row.description,
    spotifyUrl: row.spotifyUrl,
    themeFrom: row.themeFrom,
    themeTo: row.themeTo,
    tracklistComplete: row.tracklistComplete,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
    trackCount,
  };
}

/** Releases newest first (releases without a date last), each with its track count. */
export async function listReleases(
  db: ReleasesDb,
  id?: string,
): Promise<AdminAlbumSummary[]> {
  const rows = await db
    .select({
      a: albums,
      coverUrl: media.url,
      trackCount: sql<number>`(select count(*)::int from tracks t where t.album_id = ${albums.id})`,
    })
    .from(albums)
    .leftJoin(media, eq(media.id, albums.coverId))
    .where(id ? eq(albums.id, id) : undefined)
    .orderBy(
      sql`${albums.releaseDate} desc nulls last`,
      asc(albums.title),
      asc(albums.id),
    );
  return rows.map((r) => toSummary(r.a, r.coverUrl, r.trackCount));
}

/** One release with its tracks in track order and the members on each track. */
export async function getRelease(
  db: ReleasesDb,
  id: string,
): Promise<AdminAlbum | null> {
  const [summary] = await listReleases(db, id);
  if (!summary) return null;
  const rows = await db
    .select()
    .from(tracks)
    .where(eq(tracks.albumId, id))
    .orderBy(asc(tracks.trackNo));
  const links = rows.length
    ? await db
        .select()
        .from(trackMembers)
        .where(
          inArray(
            trackMembers.trackId,
            rows.map((t) => t.id),
          ),
        )
        .orderBy(asc(trackMembers.memberId))
    : [];
  const list: AdminTrack[] = rows.map((t) => ({
    id: t.id,
    trackNo: t.trackNo,
    title: t.title,
    durationSec: t.durationSec,
    isTitleTrack: t.isTitleTrack,
    spotifyUrl: t.spotifyUrl,
    youtubeUrl: t.youtubeUrl,
    memberIds: links.filter((l) => l.trackId === t.id).map((l) => l.memberId!),
  }));
  return { ...summary, tracks: list };
}

/**
 * Make `album`'s tracklist exactly `list`: numbers are 1..n in the given order, a track with an `id`
 * is updated in place (all of them in ONE statement, so swapped numbers never clash: the unique
 * constraint is checked at commit), a track without one is added, and tracks not mentioned are removed
 * (their member links go with them). Members on every kept track are replaced by the given ones.
 */
async function saveTracks(db: ReleasesDb, albumId: string, list: TrackInput[]) {
  const given = list.map((t, i) => ({
    ...t,
    id: t.id ?? randomUUID(),
    no: i + 1,
  }));
  const keptIds = list.flatMap((t) => t.id ?? []);

  await db
    .delete(tracks)
    .where(
      and(
        eq(tracks.albumId, albumId),
        keptIds.length ? notInArray(tracks.id, keptIds) : undefined,
      ),
    );

  const existing = given.filter((_, i) => list[i].id);
  if (existing.length) {
    const values = sql.join(
      existing.map(
        (t) =>
          sql`(${t.id}::uuid, ${t.no}::int, ${t.title}::text, ${t.durationSec}::int, ${t.isTitleTrack}::boolean, ${t.spotifyUrl}::text, ${t.youtubeUrl}::text)`,
      ),
      sql`, `,
    );
    await db.execute(
      sql`update tracks t set track_no = v.no, title = v.title, duration_sec = v.dur, is_title_track = v.lead, spotify_url = v.spotify, youtube_url = v.youtube
        from (values ${values}) as v(id, no, title, dur, lead, spotify, youtube)
        where t.id = v.id and t.album_id = ${albumId}::uuid`,
    );
  }

  const added = given.filter((_, i) => !list[i].id);
  if (added.length)
    await db.insert(tracks).values(
      added.map((t) => ({
        id: t.id,
        albumId,
        trackNo: t.no,
        title: t.title,
        durationSec: t.durationSec,
        isTitleTrack: t.isTitleTrack,
        spotifyUrl: t.spotifyUrl,
        youtubeUrl: t.youtubeUrl,
      })),
    );

  if (given.length) {
    await db.delete(trackMembers).where(
      inArray(
        trackMembers.trackId,
        given.map((t) => t.id),
      ),
    );
    const links = given.flatMap((t) =>
      t.memberIds.map((memberId) => ({ trackId: t.id, memberId })),
    );
    if (links.length) await db.insert(trackMembers).values(links);
  }
}

export async function createRelease(
  db: ReleasesDb,
  input: CreateAlbum,
): Promise<AdminAlbum> {
  const { tracks: list, ...fields } = input;
  const [row] = await db
    .insert(albums)
    .values(fields)
    .returning({ id: albums.id });
  // A new release has no tracks to keep, so an `id` the client sent is not trusted.
  await saveTracks(
    db,
    row.id,
    list.map((t) => ({ ...t, id: undefined })),
  );
  return (await getRelease(db, row.id))!;
}

export type UpdateResult =
  | { status: "ok"; release: AdminAlbum; previousSlug: string }
  | { status: "not_found" }
  /** A track id in the list is not on this release (someone else removed it meanwhile). */
  | { status: "stale_tracks" };

/**
 * Change release fields and, when `tracks` is present, replace the whole tracklist (see saveTracks).
 * The release row is locked first, so two editors saving at once are applied one after the other.
 */
export async function updateRelease(
  db: ReleasesDb,
  id: string,
  patch: PatchAlbum,
): Promise<UpdateResult> {
  const [current] = await db
    .select({ slug: albums.slug })
    .from(albums)
    .where(eq(albums.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const { tracks: list, ...fields } = patch;
  if (list) {
    const known = new Set(
      (
        await db
          .select({ id: tracks.id })
          .from(tracks)
          .where(eq(tracks.albumId, id))
      ).map((t) => t.id),
    );
    if (list.some((t) => t.id && !known.has(t.id)))
      return { status: "stale_tracks" };
  }

  // Always runs, so a tracklist-only edit still bumps updated_at (and updated_by, by trigger).
  await db
    .update(albums)
    .set({ ...fields, updatedAt: sql`now()` })
    .where(eq(albums.id, id));
  if (list) await saveTracks(db, id, list);

  return {
    status: "ok",
    release: (await getRelease(db, id))!,
    previousSlug: current.slug,
  };
}

export type DeleteResult =
  | { status: "deleted"; slug: string }
  | { status: "published" }
  | { status: "not_found" };

/** Only a draft or archived release can be deleted; a published one must be archived first. Tracks cascade. */
export async function deleteRelease(
  db: ReleasesDb,
  id: string,
): Promise<DeleteResult> {
  const [row] = await db
    .select({ slug: albums.slug, status: albums.status })
    .from(albums)
    .where(eq(albums.id, id))
    .for("update");
  if (!row) return { status: "not_found" };
  if (row.status === "published") return { status: "published" };
  await db.delete(albums).where(eq(albums.id, id));
  return { status: "deleted", slug: row.slug };
}
