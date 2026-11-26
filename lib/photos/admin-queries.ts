// Admin Photo queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests. Writes never open their own transaction:
// withUser() already wraps the whole callback in one.
import { eq, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { albums, media, members, photos } from "../db/schema";
import type * as schema from "../db/schema";
import type { CreatePhoto, PatchPhoto } from "./admin-schema";
import {
  publishBlockers,
  type AdminPhoto,
  type PhotoStatus,
} from "./admin-view";
import type { PhotoKind } from "./types";

export type PhotosDb = PgDatabase<PgQueryResultHKT, typeof schema>;

type PhotoRow = typeof photos.$inferSelect;

const toAdmin = (row: PhotoRow): AdminPhoto => ({
  id: row.id,
  mediaId: row.mediaId,
  memberIds: row.memberIds,
  albumId: row.albumId,
  kind: row.kind as PhotoKind | null,
  caption: row.caption ?? "",
  takenOn: row.takenOn,
  status: row.status as PhotoStatus,
  createdAt: row.createdAt.toISOString(),
});

/** The photo made from this media file, or null when the file is not in Photo. */
export async function getPhotoByMedia(
  db: PhotosDb,
  mediaId: string,
): Promise<AdminPhoto | null> {
  const [row] = await db
    .select()
    .from(photos)
    .where(eq(photos.mediaId, mediaId));
  return row ? toAdmin(row) : null;
}

/** `photos.member_ids` has no foreign key, so ids of members that no longer exist are dropped here (order kept). */
async function existingMemberIds(db: PhotosDb, ids: string[]) {
  if (ids.length === 0) return ids;
  const rows = await db
    .select({ id: members.id })
    .from(members)
    .where(inArray(members.id, ids));
  const known = new Set(rows.map((r) => r.id));
  return ids.filter((id) => known.has(id));
}

async function albumExists(db: PhotosDb, id: string) {
  const [row] = await db
    .select({ id: albums.id })
    .from(albums)
    .where(eq(albums.id, id));
  return !!row;
}

export type CreateResult =
  | { status: "ok"; photo: AdminPhoto }
  | { status: "media_not_found" }
  | { status: "exists" }
  | { status: "unknown_album" }
  | { status: "blocked"; blockers: string[] };

/**
 * Put a media file into Photo. The file row is locked first, so two editors adding the same file
 * at once cannot both pass the "one photo per file" check. Publishing is refused while the file has
 * no alt text or its license is TODO; a draft can always be saved.
 */
export async function createPhoto(
  db: PhotosDb,
  input: CreatePhoto,
): Promise<CreateResult> {
  const [file] = await db
    .select({ alt: media.alt, license: media.license })
    .from(media)
    .where(eq(media.id, input.mediaId))
    .for("update");
  if (!file) return { status: "media_not_found" };
  if (await getPhotoByMedia(db, input.mediaId)) return { status: "exists" };

  const status = input.status ?? "draft";
  if (status === "published") {
    const blockers = publishBlockers(file);
    if (blockers.length > 0) return { status: "blocked", blockers };
  }
  const albumId = input.albumId ?? null;
  if (albumId && !(await albumExists(db, albumId)))
    return { status: "unknown_album" };

  const [row] = await db
    .insert(photos)
    .values({
      mediaId: input.mediaId,
      memberIds: await existingMemberIds(db, input.memberIds ?? []),
      albumId,
      kind: input.kind ?? null,
      caption: input.caption?.trim() || null,
      takenOn: input.takenOn ?? null,
      status,
    })
    .returning();
  return { status: "ok", photo: toAdmin(row) };
}

export type UpdateResult =
  | { status: "ok"; photo: AdminPhoto }
  | { status: "not_found" }
  | { status: "unknown_album" }
  | { status: "blocked"; blockers: string[] };

/**
 * Change the fields that are present. The publish check runs when the photo goes from draft or
 * archived to published, so a caption fix on a photo that is already live is never blocked.
 */
export async function updatePhoto(
  db: PhotosDb,
  id: string,
  patch: PatchPhoto,
): Promise<UpdateResult> {
  const [current] = await db
    .select({ status: photos.status, alt: media.alt, license: media.license })
    .from(photos)
    .innerJoin(media, eq(media.id, photos.mediaId))
    .where(eq(photos.id, id))
    .for("update", { of: photos });
  if (!current) return { status: "not_found" };

  if (patch.status === "published" && current.status !== "published") {
    const blockers = publishBlockers(current);
    if (blockers.length > 0) return { status: "blocked", blockers };
  }
  if (patch.albumId && !(await albumExists(db, patch.albumId)))
    return { status: "unknown_album" };

  const set: Partial<typeof photos.$inferInsert> = {};
  if (patch.memberIds !== undefined)
    set.memberIds = await existingMemberIds(db, patch.memberIds);
  if (patch.albumId !== undefined) set.albumId = patch.albumId;
  if (patch.kind !== undefined) set.kind = patch.kind;
  if (patch.caption !== undefined) set.caption = patch.caption.trim() || null;
  if (patch.takenOn !== undefined) set.takenOn = patch.takenOn;
  if (patch.status !== undefined) set.status = patch.status;

  const [row] =
    Object.keys(set).length > 0
      ? await db.update(photos).set(set).where(eq(photos.id, id)).returning()
      : await db.select().from(photos).where(eq(photos.id, id));
  return { status: "ok", photo: toAdmin(row) };
}

export type DeleteResult = { status: "deleted" } | { status: "not_found" };

/** Take the file out of Photo. The media file itself is never touched. */
export async function deletePhoto(
  db: PhotosDb,
  id: string,
): Promise<DeleteResult> {
  const rows = await db
    .delete(photos)
    .where(eq(photos.id, id))
    .returning({ id: photos.id });
  return rows.length > 0 ? { status: "deleted" } : { status: "not_found" };
}
