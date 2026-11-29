// Admin Fan Club queries. They take any Drizzle Postgres database, so the same code runs on Neon (inside
// withUser, RLS applies) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one, and a nested
// db.transaction() on that connection would COMMIT it early. Every function checks what it needs BEFORE its
// first write and returns a failure result, so a result that is not "ok" leaves nothing behind.
import { and, asc, desc, eq, inArray, like, lt, ne } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import {
  albums,
  countdowns,
  liveMessages,
  liveRooms,
  media,
  members,
  photocards,
  profiles,
  roomItems,
} from "../db/schema";
import type * as schema from "../db/schema";
import type {
  CreateCountdown,
  CreateItem,
  CreatePhotocard,
  PatchCountdown,
  PatchItem,
  PatchPhotocard,
  RoomBody,
} from "./admin-schema";
import {
  MESSAGE_PAGE,
  MODEL_KIND,
  MODEL_MIME,
  SET_VERSIONS,
  cardReferenceProblem,
  fromStoredRule,
  fromStoredTeasers,
  imageProblem,
  modelProblem,
  publishProblem,
  toFanStatus,
  toStoredTeasers,
  type AdminCountdown,
  type AdminCountdownList,
  type AdminMessage,
  type AdminMessageList,
  type AdminPhotocard,
  type AdminPhotocardList,
  type AdminRoom,
  type AdminRoomItem,
  type AdminRoomItemList,
  type AdminRoomRef,
  type AlbumOption,
  type CountdownKind,
  type MediaFacts,
  type MediaOption,
  type MemberOption,
  type RuleKind,
  type Teaser,
} from "./admin-view";

export type FanDb = PgDatabase<PgQueryResultHKT, typeof schema>;

/** The outcome of a write: the value, or why nothing was written. */
export type Write<T> =
  | { status: "ok"; value: T }
  | { status: "not_found" }
  /** 400: the saved result would break a rule. */
  | { status: "invalid"; error: string }
  /** 409: the change collides with something that already exists. */
  | { status: "conflict"; error: string };

const ok = <T>(value: T): Write<T> => ({ status: "ok", value });
const invalid = <T>(error: string): Write<T> => ({ status: "invalid", error });
const toDate = (iso: string) => new Date(iso);

// ---------------------------------------------------------------- media

type MediaRow = typeof media.$inferSelect;

const toOption = (m: MediaRow): MediaOption => ({
  id: m.id,
  name: m.path.split("/").pop() ?? m.path,
  url: m.url,
  alt: m.alt,
  credit: m.credit,
  license: m.license,
});

const MEDIA_LIST_CAP = 500;

/** Licensed images, newest first. */
async function listImages(db: FanDb): Promise<MediaOption[]> {
  const rows = await db
    .select()
    .from(media)
    .where(and(like(media.mimeType, "image/%"), ne(media.license, "todo")))
    .orderBy(desc(media.createdAt), asc(media.id))
    .limit(MEDIA_LIST_CAP);
  return rows.map(toOption);
}

/** Licensed .glb models, newest first. */
async function listModels(db: FanDb): Promise<MediaOption[]> {
  const rows = await db
    .select()
    .from(media)
    .where(
      and(
        eq(media.kind, MODEL_KIND),
        eq(media.mimeType, MODEL_MIME),
        ne(media.license, "todo"),
      ),
    )
    .orderBy(desc(media.createdAt), asc(media.id))
    .limit(MEDIA_LIST_CAP);
  return rows.map(toOption);
}

async function mediaFacts(
  db: FanDb,
  ids: string[],
): Promise<Map<string, MediaFacts>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: media.id,
      mimeType: media.mimeType,
      kind: media.kind,
      license: media.license,
    })
    .from(media)
    .where(inArray(media.id, ids));
  return new Map(rows.map((r) => [r.id, r]));
}

/** Why the chosen image cannot be used, or null. */
async function checkImage(db: FanDb, id: string): Promise<string | null> {
  return imageProblem((await mediaFacts(db, [id])).get(id));
}

async function checkModel(db: FanDb, id: string): Promise<string | null> {
  return modelProblem((await mediaFacts(db, [id])).get(id));
}

async function checkTeaserImages(
  db: FanDb,
  teasers: Teaser[],
): Promise<string | null> {
  const facts = await mediaFacts(db, [
    ...new Set(teasers.map((t) => t.mediaId)),
  ]);
  for (const [i, t] of teasers.entries()) {
    const problem = imageProblem(facts.get(t.mediaId));
    if (problem) return `Teaser ${i + 1}: ${problem}`;
  }
  return null;
}

// ---------------------------------------------------------------- albums and members (for the pickers)

async function listAlbums(db: FanDb): Promise<AlbumOption[]> {
  const rows = await db
    .select({
      id: albums.id,
      title: albums.title,
      status: albums.status,
      releaseDate: albums.releaseDate,
    })
    .from(albums)
    .orderBy(desc(albums.releaseDate), asc(albums.title), asc(albums.id));
  return rows.map((a) => ({ ...a, status: toFanStatus(a.status) }));
}

async function listMembers(db: FanDb): Promise<MemberOption[]> {
  const rows = await db
    .select({
      id: members.id,
      stageName: members.stageName,
      colorHex: members.colorHex,
      status: members.status,
    })
    .from(members)
    .orderBy(asc(members.sortOrder), asc(members.stageName), asc(members.id));
  return rows.map((m) => ({ ...m, status: toFanStatus(m.status) }));
}

async function albumExists(db: FanDb, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: albums.id })
    .from(albums)
    .where(eq(albums.id, id));
  return !!row;
}

// ---------------------------------------------------------------- countdowns and live rooms

const toRoom = (r: typeof liveRooms.$inferSelect): AdminRoom => ({
  id: r.id,
  countdownId: r.countdownId,
  opensAt: r.opensAt.toISOString(),
  closesAt: r.closesAt.toISOString(),
  slowModeSec: r.slowModeSec,
  cheers: r.cheers,
});

const toCountdown = (
  c: typeof countdowns.$inferSelect,
  room: typeof liveRooms.$inferSelect | null,
): AdminCountdown => ({
  id: c.id,
  title: c.title,
  kind: c.kind as CountdownKind,
  targetAt: c.targetAt.toISOString(),
  albumId: c.albumId,
  teasers: fromStoredTeasers(c.teasers),
  status: toFanStatus(c.status),
  room: room ? toRoom(room) : null,
});

async function loadCountdowns(
  db: FanDb,
  id?: string,
): Promise<AdminCountdown[]> {
  const rows = await db
    .select({ c: countdowns, r: liveRooms })
    .from(countdowns)
    .leftJoin(liveRooms, eq(liveRooms.countdownId, countdowns.id))
    .where(id ? eq(countdowns.id, id) : undefined)
    .orderBy(desc(countdowns.targetAt), asc(countdowns.id));
  return rows.map(({ c, r }) => toCountdown(c, r));
}

export async function getCountdown(
  db: FanDb,
  id: string,
): Promise<AdminCountdown | null> {
  return (await loadCountdowns(db, id))[0] ?? null;
}

/** Every countdown (drafts included, latest target first) with its live room, and the pickers' lists. */
export async function listCountdowns(db: FanDb): Promise<AdminCountdownList> {
  const [items, albumOptions, images] = await Promise.all([
    loadCountdowns(db),
    listAlbums(db),
    listImages(db),
  ]);
  return { items, options: { albums: albumOptions, images } };
}

export async function createCountdown(
  db: FanDb,
  input: CreateCountdown,
): Promise<Write<AdminCountdown>> {
  const error =
    publishProblem(input) ??
    (input.albumId && !(await albumExists(db, input.albumId))
      ? "The chosen album no longer exists. Pick another."
      : null) ??
    (await checkTeaserImages(db, input.teasers));
  if (error) return invalid(error);

  const [row] = await db
    .insert(countdowns)
    .values({
      title: input.title,
      kind: input.kind,
      targetAt: toDate(input.targetAt),
      albumId: input.albumId,
      teasers: toStoredTeasers(input.teasers),
      status: input.status,
    })
    .returning({ id: countdowns.id });
  return ok((await getCountdown(db, row.id))!);
}

/**
 * Change fields of one countdown. The publish rule runs on the saved result when the status or the target
 * changes; teaser images are checked when they change or the countdown is being published, so a countdown whose
 * image lost its license can still be unpublished or deleted.
 */
export async function updateCountdown(
  db: FanDb,
  id: string,
  patch: PatchCountdown,
): Promise<Write<AdminCountdown>> {
  const [current] = await db
    .select()
    .from(countdowns)
    .where(eq(countdowns.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const title = patch.title ?? current.title;
  const targetAt = patch.targetAt ?? current.targetAt.toISOString();
  const status = patch.status ?? toFanStatus(current.status);
  const teasers = patch.teasers ?? fromStoredTeasers(current.teasers);
  const publishing = patch.status === "published";

  const error =
    (publishing || patch.targetAt !== undefined
      ? publishProblem({ status, title, targetAt })
      : null) ??
    (patch.albumId && !(await albumExists(db, patch.albumId))
      ? "The chosen album no longer exists. Pick another."
      : null) ??
    (patch.teasers !== undefined || publishing
      ? await checkTeaserImages(db, teasers)
      : null);
  if (error) return invalid(error);

  await db
    .update(countdowns)
    .set({
      ...(patch.title !== undefined && { title: patch.title }),
      ...(patch.kind !== undefined && { kind: patch.kind }),
      ...(patch.targetAt !== undefined && {
        targetAt: toDate(patch.targetAt),
      }),
      ...(patch.albumId !== undefined && { albumId: patch.albumId }),
      ...(patch.teasers !== undefined && {
        teasers: toStoredTeasers(patch.teasers),
      }),
      ...(patch.status !== undefined && { status: patch.status }),
    })
    .where(eq(countdowns.id, id));
  return ok((await getCountdown(db, id))!);
}

/** Deleting a countdown also deletes its live room and the room's chat (the database cascades). */
export async function deleteCountdown(
  db: FanDb,
  id: string,
): Promise<Write<{ deleted: true }>> {
  const rows = await db
    .delete(countdowns)
    .where(eq(countdowns.id, id))
    .returning({ id: countdowns.id });
  return rows.length > 0 ? ok({ deleted: true }) : { status: "not_found" };
}

/** Create or change the live room of a countdown (one room each). The cheer total is never reset. */
export async function saveRoom(
  db: FanDb,
  countdownId: string,
  body: RoomBody,
): Promise<Write<AdminRoom>> {
  const [countdown] = await db
    .select({ id: countdowns.id })
    .from(countdowns)
    .where(eq(countdowns.id, countdownId))
    .for("update");
  if (!countdown) return { status: "not_found" };

  const values = {
    opensAt: toDate(body.opensAt),
    closesAt: toDate(body.closesAt),
    slowModeSec: body.slowModeSec,
  };
  const [row] = await db
    .insert(liveRooms)
    .values({ countdownId, ...values })
    .onConflictDoUpdate({ target: liveRooms.countdownId, set: values })
    .returning();
  return ok(toRoom(row));
}

/** Closing a room for good: its chat and cheer total go with it. */
export async function deleteRoom(
  db: FanDb,
  countdownId: string,
): Promise<Write<{ deleted: true }>> {
  const rows = await db
    .delete(liveRooms)
    .where(eq(liveRooms.countdownId, countdownId))
    .returning({ id: liveRooms.id });
  return rows.length > 0 ? ok({ deleted: true }) : { status: "not_found" };
}

// ---------------------------------------------------------------- photocards

const toCard = (
  p: typeof photocards.$inferSelect,
  m: MediaRow | null,
): AdminPhotocard => ({
  id: p.id,
  albumId: p.albumId,
  memberId: p.memberId,
  version: p.version,
  imageId: p.imageId,
  image: m ? toOption(m) : null,
  sortOrder: p.sortOrder,
  status: toFanStatus(p.status),
});

async function loadCards(db: FanDb, id?: string): Promise<AdminPhotocard[]> {
  const rows = await db
    .select({ p: photocards, m: media })
    .from(photocards)
    .leftJoin(media, eq(media.id, photocards.imageId))
    .where(id ? eq(photocards.id, id) : undefined)
    .orderBy(
      asc(photocards.sortOrder),
      asc(photocards.version),
      asc(photocards.id),
    );
  return rows.map(({ p, m }) => toCard(p, m));
}

export async function getPhotocard(
  db: FanDb,
  id: string,
): Promise<AdminPhotocard | null> {
  return (await loadCards(db, id))[0] ?? null;
}

/** Every photocard (drafts included) and the album, member and image lists the editor picks from. */
export async function listPhotocards(db: FanDb): Promise<AdminPhotocardList> {
  const [items, albumOptions, memberOptions, images] = await Promise.all([
    loadCards(db),
    listAlbums(db),
    listMembers(db),
    listImages(db),
  ]);
  return {
    items,
    options: { albums: albumOptions, members: memberOptions, images },
  };
}

/** Album and member facts for the reference rule: missing when the row is gone. */
async function cardReferences(db: FanDb, albumId: string, memberId: string) {
  const [[album], [member]] = await Promise.all([
    db
      .select({ title: albums.title, status: albums.status })
      .from(albums)
      .where(eq(albums.id, albumId)),
    db
      .select({ stageName: members.stageName, status: members.status })
      .from(members)
      .where(eq(members.id, memberId)),
  ]);
  return { album, member };
}

async function cardExists(
  db: FanDb,
  key: { albumId: string; memberId: string; version: string },
  exceptId?: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: photocards.id })
    .from(photocards)
    .where(
      and(
        eq(photocards.albumId, key.albumId),
        eq(photocards.memberId, key.memberId),
        eq(photocards.version, key.version),
        exceptId ? ne(photocards.id, exceptId) : undefined,
      ),
    );
  return !!row;
}

const CARD_EXISTS =
  "That card already exists for this album, member and version.";

export async function createPhotocard(
  db: FanDb,
  input: CreatePhotocard,
): Promise<Write<AdminPhotocard>> {
  const { album, member } = await cardReferences(
    db,
    input.albumId,
    input.memberId,
  );
  const error =
    cardReferenceProblem(album, member, input.status) ??
    (input.imageId ? await checkImage(db, input.imageId) : null);
  if (error) return invalid(error);
  if (await cardExists(db, input))
    return { status: "conflict", error: CARD_EXISTS };

  const [row] = await db
    .insert(photocards)
    .values(input)
    .returning({ id: photocards.id });
  return ok((await getPhotocard(db, row.id))!);
}

export async function updatePhotocard(
  db: FanDb,
  id: string,
  patch: PatchPhotocard,
): Promise<Write<AdminPhotocard>> {
  const [current] = await db
    .select()
    .from(photocards)
    .where(eq(photocards.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const merged = {
    albumId: patch.albumId ?? current.albumId,
    memberId: patch.memberId ?? current.memberId,
    version: patch.version ?? current.version,
    imageId: patch.imageId === undefined ? current.imageId : patch.imageId,
    status: patch.status ?? toFanStatus(current.status),
  };
  const publishing = patch.status === "published";
  const referencesChanged =
    patch.albumId !== undefined || patch.memberId !== undefined;

  let error: string | null = null;
  if (publishing || referencesChanged) {
    const { album, member } = await cardReferences(
      db,
      merged.albumId,
      merged.memberId,
    );
    error = cardReferenceProblem(album, member, merged.status);
  }
  if (!error && merged.imageId && (patch.imageId !== undefined || publishing))
    error = await checkImage(db, merged.imageId);
  if (error) return invalid(error);

  if (
    (referencesChanged || patch.version !== undefined) &&
    (await cardExists(db, merged, id))
  )
    return { status: "conflict", error: CARD_EXISTS };

  await db.update(photocards).set(patch).where(eq(photocards.id, id));
  return ok((await getPhotocard(db, id))!);
}

/** A card fans collected is removed from their binders; one that sits in a trade cannot be deleted (409 by the route). */
export async function deletePhotocard(
  db: FanDb,
  id: string,
): Promise<Write<{ deleted: true }>> {
  const rows = await db
    .delete(photocards)
    .where(eq(photocards.id, id))
    .returning({ id: photocards.id });
  return rows.length > 0 ? ok({ deleted: true }) : { status: "not_found" };
}

/**
 * "Create the set" for an album: one DRAFT card per member and version (A and B), skipping those that exist.
 * Safe to run twice: `on conflict do nothing` on (album, member, version).
 */
export async function createPhotocardSet(
  db: FanDb,
  albumId: string,
): Promise<Write<{ created: number; skipped: number }>> {
  if (!(await albumExists(db, albumId))) return { status: "not_found" };
  const memberRows = await db
    .select({ id: members.id })
    .from(members)
    .orderBy(asc(members.sortOrder), asc(members.stageName), asc(members.id));
  if (memberRows.length === 0)
    return invalid("There are no members yet. Add members first.");

  const wanted = memberRows.flatMap((m, i) =>
    SET_VERSIONS.map((version, v) => ({
      albumId,
      memberId: m.id,
      version,
      sortOrder: i * SET_VERSIONS.length + v,
      status: "draft" as const,
    })),
  );
  const inserted = await db
    .insert(photocards)
    .values(wanted)
    .onConflictDoNothing()
    .returning({ id: photocards.id });
  return ok({
    created: inserted.length,
    skipped: wanted.length - inserted.length,
  });
}

// ---------------------------------------------------------------- room items

const toItem = (
  r: typeof roomItems.$inferSelect,
  m: MediaRow | null,
): AdminRoomItem => {
  const rule = fromStoredRule(r.unlockRule);
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    ruleKind: rule.kind,
    ruleCount: rule.count,
    modelId: r.modelId,
    model: m ? toOption(m) : null,
    status: toFanStatus(r.status),
  };
};

async function loadItems(db: FanDb, id?: string): Promise<AdminRoomItem[]> {
  const rows = await db
    .select({ r: roomItems, m: media })
    .from(roomItems)
    .leftJoin(media, eq(media.id, roomItems.modelId))
    .where(id ? eq(roomItems.id, id) : undefined)
    .orderBy(asc(roomItems.name), asc(roomItems.id));
  return rows.map(({ r, m }) => toItem(r, m));
}

export async function getRoomItem(
  db: FanDb,
  id: string,
): Promise<AdminRoomItem | null> {
  return (await loadItems(db, id))[0] ?? null;
}

export async function listRoomItems(db: FanDb): Promise<AdminRoomItemList> {
  const [items, models] = await Promise.all([loadItems(db), listModels(db)]);
  return { items, options: { models } };
}

async function slugTaken(
  db: FanDb,
  slug: string,
  exceptId?: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: roomItems.id })
    .from(roomItems)
    .where(
      and(
        eq(roomItems.slug, slug),
        exceptId ? ne(roomItems.id, exceptId) : undefined,
      ),
    );
  return !!row;
}

const SLUG_TAKEN = "That slug is already used by another item.";
const storedRule = (kind: RuleKind | string, count: number) => ({
  kind,
  count,
});

export async function createRoomItem(
  db: FanDb,
  input: CreateItem,
): Promise<Write<AdminRoomItem>> {
  if (input.modelId) {
    const error = await checkModel(db, input.modelId);
    if (error) return invalid(error);
  }
  if (await slugTaken(db, input.slug))
    return { status: "conflict", error: SLUG_TAKEN };

  const [row] = await db
    .insert(roomItems)
    .values({
      slug: input.slug,
      name: input.name,
      unlockRule: storedRule(input.ruleKind, input.ruleCount),
      modelId: input.modelId,
      status: input.status,
    })
    .returning({ id: roomItems.id });
  return ok((await getRoomItem(db, row.id))!);
}

export async function updateRoomItem(
  db: FanDb,
  id: string,
  patch: PatchItem,
): Promise<Write<AdminRoomItem>> {
  const [current] = await db
    .select()
    .from(roomItems)
    .where(eq(roomItems.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const rule = fromStoredRule(current.unlockRule);
  const modelId = patch.modelId === undefined ? current.modelId : patch.modelId;
  const publishing = patch.status === "published";
  if (modelId && (patch.modelId !== undefined || publishing)) {
    const error = await checkModel(db, modelId);
    if (error) return invalid(error);
  }
  if (patch.slug !== undefined && (await slugTaken(db, patch.slug, id)))
    return { status: "conflict", error: SLUG_TAKEN };

  await db
    .update(roomItems)
    .set({
      ...(patch.slug !== undefined && { slug: patch.slug }),
      ...(patch.name !== undefined && { name: patch.name }),
      ...((patch.ruleKind !== undefined || patch.ruleCount !== undefined) && {
        unlockRule: storedRule(
          patch.ruleKind ?? rule.kind,
          patch.ruleCount ?? rule.count,
        ),
      }),
      ...(patch.modelId !== undefined && { modelId: patch.modelId }),
      ...(patch.status !== undefined && { status: patch.status }),
    })
    .where(eq(roomItems.id, id));
  return ok((await getRoomItem(db, id))!);
}

/** Fans who already unlocked the item lose it from their room (the database cascades). */
export async function deleteRoomItem(
  db: FanDb,
  id: string,
): Promise<Write<{ deleted: true }>> {
  const rows = await db
    .delete(roomItems)
    .where(eq(roomItems.id, id))
    .returning({ id: roomItems.id });
  return rows.length > 0 ? ok({ deleted: true }) : { status: "not_found" };
}

// ---------------------------------------------------------------- live moderation

/** Every live room with its countdown's title, the one opening latest first. */
export async function listRoomRefs(db: FanDb): Promise<AdminRoomRef[]> {
  const rows = await db
    .select({ r: liveRooms, title: countdowns.title })
    .from(liveRooms)
    .innerJoin(countdowns, eq(countdowns.id, liveRooms.countdownId))
    .orderBy(desc(liveRooms.opensAt), asc(liveRooms.id));
  return rows.map(({ r, title }) => ({
    id: r.id,
    countdownId: r.countdownId,
    countdownTitle: title,
    opensAt: r.opensAt.toISOString(),
    closesAt: r.closesAt.toISOString(),
    cheers: r.cheers,
  }));
}

const NO_NAME = "Unnamed fan";

const toMessage = (
  m: typeof liveMessages.$inferSelect,
  displayName: string | null,
): AdminMessage => ({
  id: m.id,
  roomId: m.roomId,
  userId: m.userId,
  displayName: displayName?.trim() || NO_NAME,
  body: m.body,
  isHidden: m.isHidden,
  createdAt: m.createdAt.toISOString(),
});

/**
 * The newest messages of a room, hidden ones included (RLS shows them to editors), newest first. `before` pages
 * back from a message id.
 */
export async function listMessages(
  db: FanDb,
  roomId: string,
  opts: { before?: number; limit?: number } = {},
): Promise<AdminMessageList> {
  const limit = opts.limit ?? MESSAGE_PAGE;
  const rows = await db
    .select({ m: liveMessages, name: profiles.displayName })
    .from(liveMessages)
    .innerJoin(profiles, eq(profiles.id, liveMessages.userId))
    .where(
      and(
        eq(liveMessages.roomId, roomId),
        opts.before ? lt(liveMessages.id, opts.before) : undefined,
      ),
    )
    .orderBy(desc(liveMessages.id))
    .limit(limit + 1);
  return {
    items: rows.slice(0, limit).map(({ m, name }) => toMessage(m, name)),
    more: rows.length > limit,
  };
}

/** Hide or show one message. RLS lets only editors update `is_hidden`, and it is the only column they may change. */
export async function setMessageHidden(
  db: FanDb,
  id: number,
  isHidden: boolean,
): Promise<Write<AdminMessage>> {
  const updated = await db
    .update(liveMessages)
    .set({ isHidden })
    .where(eq(liveMessages.id, id))
    .returning({ id: liveMessages.id });
  if (updated.length === 0) return { status: "not_found" };

  const [row] = await db
    .select({ m: liveMessages, name: profiles.displayName })
    .from(liveMessages)
    .innerJoin(profiles, eq(profiles.id, liveMessages.userId))
    .where(eq(liveMessages.id, id));
  return ok(toMessage(row.m, row.name));
}
