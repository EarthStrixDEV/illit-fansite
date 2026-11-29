// Media library queries. Take any Drizzle Postgres database so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
import { and, count, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import {
  unionAll,
  type PgDatabase,
  type PgQueryResultHKT,
} from "drizzle-orm/pg-core";
import {
  albums,
  citySpots,
  events,
  heroSlides,
  media,
  members,
  photos,
  posts,
} from "../db/schema";
import type * as schema from "../db/schema";
import type { MediaPatch, ListQuery, UploadFields } from "./schema";
import {
  needsAlt,
  type MediaItem,
  type MediaKind,
  type MediaLicense,
  type MediaListResult,
  type MediaUsage,
} from "./types";

export type MediaDb = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Where the file lives once uploaded; width and height are null when unreadable. */
export type StoredFile = {
  path: string;
  url: string;
  mimeType: string;
  width: number | null;
  height: number | null;
};

export type NewMedia = UploadFields & StoredFile & { uploadedBy: string };

type MediaRow = typeof media.$inferSelect;

function toItem(row: MediaRow, usageCount: number): MediaItem {
  return {
    id: row.id,
    path: row.path,
    url: row.url,
    mimeType: row.mimeType,
    width: row.width,
    height: row.height,
    alt: row.alt,
    credit: row.credit,
    kind: row.kind as MediaKind,
    license: row.license as MediaLicense,
    sourceUrl: row.sourceUrl,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt.toISOString(),
    usageCount,
    needsAttention:
      (needsAlt(row.kind as MediaKind) && !row.alt?.trim()) ||
      row.license === "todo",
  };
}

// Keep in step with needsAlt in ./types: a model ('models') needs no alt text.
const altMissing = sql`(${media.kind} <> 'models' and btrim(coalesce(${media.alt}, '')) = '')`;
const needsAttention = sql`(${altMissing} or ${media.license} = 'todo')`;

/** Every column that points at media.id, one row per reference. Keep in step with the schema. */
function references(db: MediaDb) {
  return unionAll(
    db.select({ mediaId: members.avatarId }).from(members),
    db.select({ mediaId: members.coverId }).from(members),
    db.select({ mediaId: albums.coverId }).from(albums),
    db.select({ mediaId: photos.mediaId }).from(photos),
    db.select({ mediaId: posts.coverId }).from(posts),
    db.select({ mediaId: events.posterId }).from(events),
    db.select({ mediaId: heroSlides.imageId }).from(heroSlides),
    db.select({ mediaId: citySpots.modelId }).from(citySpots),
  ).as("refs");
}

async function usageCounts(db: MediaDb, id?: string) {
  const refs = references(db);
  const rows = await db
    .select({ mediaId: refs.mediaId, n: count() })
    .from(refs)
    .where(id ? eq(refs.mediaId, id) : isNotNull(refs.mediaId))
    .groupBy(refs.mediaId);
  return new Map(rows.map((r) => [r.mediaId, r.n]));
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, "\\$&");

/** Newest first. `q` matches path, alt or credit (case-insensitive). */
export async function listMedia(
  db: MediaDb,
  { q, kind }: ListQuery = {},
): Promise<MediaListResult> {
  const needle = q ? `%${likeEscape(q)}%` : undefined;
  const rows = await db
    .select()
    .from(media)
    .where(
      and(
        kind ? eq(media.kind, kind) : undefined,
        needle
          ? or(
              ilike(media.path, needle),
              ilike(media.alt, needle),
              ilike(media.credit, needle),
            )
          : undefined,
      ),
    )
    .orderBy(desc(media.createdAt), desc(media.id));
  const counts = await usageCounts(db);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*) filter (where ${needsAttention})::int` })
    .from(media);
  return {
    items: rows.map((r) => toItem(r, counts.get(r.id) ?? 0)),
    needAttention: n,
  };
}

export async function getMedia(
  db: MediaDb,
  id: string,
): Promise<MediaItem | null> {
  const [row] = await db.select().from(media).where(eq(media.id, id));
  if (!row) return null;
  const counts = await usageCounts(db, id);
  return toItem(row, counts.get(id) ?? 0);
}

// Section pages only: detail pages do not exist yet. Photos, hero slides and city spots have no
// admin section of their own yet, so they point at the media library.
const HREF = {
  member: "/admin/members",
  album: "/admin/releases",
  photo: "/admin/media",
  post: "/admin/blog",
  event: "/admin/schedule",
  hero_slide: "/admin/media",
  city_spot: "/admin/media",
} as const;

/** Every place `id` is used. A file used twice by one row (a member's avatar and cover) lists twice. */
export async function getMediaUsage(
  db: MediaDb,
  id: string,
): Promise<MediaUsage[]> {
  const [
    memberRows,
    albumRows,
    photoRows,
    postRows,
    eventRows,
    slideRows,
    spotRows,
  ] = await Promise.all([
    db
      .select({
        id: members.id,
        name: members.stageName,
        avatarId: members.avatarId,
        coverId: members.coverId,
      })
      .from(members)
      .where(or(eq(members.avatarId, id), eq(members.coverId, id))),
    db
      .select({ id: albums.id, title: albums.title })
      .from(albums)
      .where(eq(albums.coverId, id)),
    db
      .select({ id: photos.id, caption: photos.caption })
      .from(photos)
      .where(eq(photos.mediaId, id)),
    db
      .select({ id: posts.id, title: posts.title })
      .from(posts)
      .where(eq(posts.coverId, id)),
    db
      .select({ id: events.id, title: events.title })
      .from(events)
      .where(eq(events.posterId, id)),
    db
      .select({ id: heroSlides.id, headline: heroSlides.headline })
      .from(heroSlides)
      .where(eq(heroSlides.imageId, id)),
    db
      .select({ id: citySpots.id, name: citySpots.name })
      .from(citySpots)
      .where(eq(citySpots.modelId, id)),
  ]);

  return [
    ...memberRows.flatMap((m) => [
      ...(m.avatarId === id ? [use("member", m.id, `${m.name} (avatar)`)] : []),
      ...(m.coverId === id ? [use("member", m.id, `${m.name} (cover)`)] : []),
    ]),
    ...albumRows.map((r) => use("album", r.id, `${r.title} (cover)`)),
    ...photoRows.map((r) =>
      use("photo", r.id, r.caption ? `Photo: ${r.caption}` : "Photo"),
    ),
    ...postRows.map((r) => use("post", r.id, `${r.title} (cover)`)),
    ...eventRows.map((r) => use("event", r.id, `${r.title} (poster)`)),
    ...slideRows.map((r) =>
      use(
        "hero_slide",
        r.id,
        `Hero slide${r.headline ? `: ${r.headline}` : ""}`,
      ),
    ),
    ...spotRows.map((r) => use("city_spot", r.id, `${r.name} (model)`)),
  ];
}

function use(
  entity: MediaUsage["entity"],
  id: string,
  label: string,
): MediaUsage {
  return { entity, id, label, href: HREF[entity] };
}

export async function createMedia(
  db: MediaDb,
  input: NewMedia,
): Promise<MediaItem> {
  const [row] = await db
    .insert(media)
    .values({
      path: input.path,
      url: input.url,
      mimeType: input.mimeType,
      width: input.width,
      height: input.height,
      alt: input.alt ?? null,
      credit: input.credit,
      kind: input.kind,
      license: input.license,
      sourceUrl: input.sourceUrl ?? null,
      uploadedBy: input.uploadedBy,
    })
    .returning();
  return toItem(row, 0);
}

/** Edit metadata. Null when the file does not exist. */
export async function updateMedia(
  db: MediaDb,
  id: string,
  patch: MediaPatch,
): Promise<MediaItem | null> {
  if (Object.keys(patch).length > 0)
    await db.update(media).set(patch).where(eq(media.id, id));
  return getMedia(db, id);
}

/**
 * Point the row at a new file, keeping its id so every reference stays valid.
 * Returns the old file so the caller can delete it from Blob once this commits. Null when not found.
 */
export async function replaceMediaFile(
  db: MediaDb,
  id: string,
  file: StoredFile,
): Promise<{
  item: MediaItem;
  previous: { path: string; url: string };
} | null> {
  const [old] = await db
    .select({ path: media.path, url: media.url })
    .from(media)
    .where(eq(media.id, id))
    .for("update");
  if (!old) return null;
  await db.update(media).set(file).where(eq(media.id, id));
  const item = await getMedia(db, id);
  return item && { item, previous: old };
}

export type DeleteResult =
  | { status: "deleted"; media: MediaItem }
  | { status: "in_use"; usage: MediaUsage[] }
  | { status: "not_found" };

/**
 * Delete the row unless something uses it. The row is locked first, so a reference added
 * concurrently waits (photos.media_id would otherwise cascade-delete the photo).
 * The caller deletes the Blob after the transaction commits.
 */
export async function deleteMedia(
  db: MediaDb,
  id: string,
): Promise<DeleteResult> {
  const [locked] = await db
    .select({ id: media.id })
    .from(media)
    .where(eq(media.id, id))
    .for("update");
  if (!locked) return { status: "not_found" };
  const usage = await getMediaUsage(db, id);
  if (usage.length > 0) return { status: "in_use", usage };
  const [row] = await db.delete(media).where(eq(media.id, id)).returning();
  return { status: "deleted", media: toItem(row, 0) };
}
