// Admin City (spots) queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies: only editors may write) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one, and a nested
// db.transaction() on that connection would COMMIT it early. Every function checks what it needs BEFORE its
// first write and returns a failure result, so a result that is not "ok" leaves nothing behind.
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { citySpots, events, media, members, posts } from "../db/schema";
import type * as schema from "../db/schema";
import type { CreateSpot, PatchSpot } from "./admin-schema";
import {
  MAX_SPOTS,
  LINK_TYPE_LABEL,
  modelProblem,
  normalizeLink,
  spotIssues,
  type AdminSpot,
  type ModelOption,
  type SpotFields,
  type SpotOptions,
  type SpotStatus,
} from "./admin-view";
import { MODEL_MIME } from "./types";

export type CityDb = PgDatabase<PgQueryResultHKT, typeof schema>;

// 'archived' exists in the enum but nothing here writes it; the screen treats it as a draft.
const toStatus = (s: string): SpotStatus =>
  s === "published" ? "published" : "draft";

const fileName = (path: string) => path.split("/").pop() || path;

const toModel = (m: typeof media.$inferSelect): ModelOption => ({
  id: m.id,
  name: fileName(m.path),
  credit: m.credit,
  license: m.license,
});

type SpotRow = {
  s: typeof citySpots.$inferSelect;
  m: typeof media.$inferSelect | null;
};

const toAdmin = ({ s, m }: SpotRow): AdminSpot => ({
  id: s.id,
  name: s.name,
  description: s.description,
  posX: s.posX,
  posY: s.posY,
  posZ: s.posZ,
  scale: s.scale,
  colorHex: s.colorHex,
  modelId: s.modelId,
  model: m ? toModel(m) : null,
  // The check constraint allows only these four values.
  linkType: s.linkType as AdminSpot["linkType"],
  linkId: s.linkId,
  linkUrl: s.linkUrl,
  status: toStatus(s.status),
});

/** Spots by name (or just `id`). */
async function load(db: CityDb, id?: string): Promise<AdminSpot[]> {
  const rows = await db
    .select({ s: citySpots, m: media })
    .from(citySpots)
    .leftJoin(media, eq(media.id, citySpots.modelId))
    .where(id ? eq(citySpots.id, id) : undefined)
    .orderBy(asc(citySpots.name), asc(citySpots.id));
  return rows.map(toAdmin);
}

export async function getSpot(
  db: CityDb,
  id: string,
): Promise<AdminSpot | null> {
  return (await load(db, id))[0] ?? null;
}

/** The pickers' lists: every member, event and post (drafts included) and every licensed .glb. */
export async function loadOptions(db: CityDb): Promise<SpotOptions> {
  const [memberRows, eventRows, postRows, modelRows] = await Promise.all([
    db
      .select({
        id: members.id,
        name: members.stageName,
        color: members.colorHex,
        status: members.status,
      })
      .from(members)
      .orderBy(asc(members.sortOrder), asc(members.stageName)),
    db
      .select({
        id: events.id,
        title: events.title,
        startsAt: events.startsAt,
        status: events.status,
      })
      .from(events)
      .orderBy(desc(events.startsAt)),
    db
      .select({ id: posts.id, title: posts.title, status: posts.status })
      .from(posts)
      .orderBy(desc(posts.createdAt)),
    db
      .select()
      .from(media)
      .where(and(eq(media.mimeType, MODEL_MIME), ne(media.license, "todo")))
      .orderBy(desc(media.createdAt), asc(media.path)),
  ]);
  return {
    members: memberRows.map((r) => ({ ...r, status: toStatus(r.status) })),
    events: eventRows.map((r) => ({
      id: r.id,
      title: r.title,
      startsAt: r.startsAt.toISOString(),
      status: toStatus(r.status),
    })),
    posts: postRows.map((r) => ({ ...r, status: toStatus(r.status) })),
    models: modelRows.map(toModel),
  };
}

export async function listSpots(
  db: CityDb,
): Promise<{ items: AdminSpot[]; options: SpotOptions }> {
  return { items: await load(db), options: await loadOptions(db) };
}

/** Serializes writes that depend on the whole list (the cap) until commit. */
async function lockList(db: CityDb) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext('city_spots'))`);
}

/** Why the chosen media file cannot be a spot's model, or null. */
async function checkModel(db: CityDb, modelId: string): Promise<string | null> {
  const [file] = await db
    .select({ mimeType: media.mimeType, license: media.license })
    .from(media)
    .where(eq(media.id, modelId));
  if (!file) return "The chosen model no longer exists. Pick another.";
  return modelProblem(file);
}

/** Why the link target does not exist, or null. A URL link has no row to look for. */
async function checkLink(
  db: CityDb,
  link: Pick<SpotFields, "linkType" | "linkId">,
): Promise<string | null> {
  const { linkType, linkId } = link;
  if (!linkType || linkType === "url" || !linkId) return null;
  const found =
    linkType === "member"
      ? await db
          .select({ id: members.id })
          .from(members)
          .where(eq(members.id, linkId))
      : linkType === "event"
        ? await db
            .select({ id: events.id })
            .from(events)
            .where(eq(events.id, linkId))
        : await db
            .select({ id: posts.id })
            .from(posts)
            .where(eq(posts.id, linkId));
  return found.length > 0
    ? null
    : `The chosen ${LINK_TYPE_LABEL[linkType].toLowerCase()} no longer exists. Pick another.`;
}

export type CreateResult =
  | { status: "ok"; spot: AdminSpot }
  /** 400: the model or the link target does not qualify. */
  | { status: "invalid"; error: string }
  /** 409: the city already has MAX_SPOTS spots. */
  | { status: "full" };

export async function createSpot(
  db: CityDb,
  input: CreateSpot,
): Promise<CreateResult> {
  await lockList(db);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(citySpots);
  if (count >= MAX_SPOTS) return { status: "full" };

  const values = normalizeLink(input);
  const error =
    (values.modelId ? await checkModel(db, values.modelId) : null) ??
    (await checkLink(db, values));
  if (error) return { status: "invalid", error };

  const [row] = await db
    .insert(citySpots)
    .values(values)
    .returning({ id: citySpots.id });
  return { status: "ok", spot: (await getSpot(db, row.id))! };
}

export type UpdateResult =
  | { status: "ok"; spot: AdminSpot }
  | { status: "not_found" }
  /** 400: the saved result would break a rule (range, link, model). */
  | { status: "invalid"; error: string };

/**
 * Change fields of one spot. The rules that span fields run on the saved result, so a PATCH that only publishes
 * still needs the link target the spot already has. The model and the link target are looked up when they change or
 * the spot is being published, so a spot whose model lost its license can still be unpublished or deleted.
 */
export async function updateSpot(
  db: CityDb,
  id: string,
  patch: PatchSpot,
): Promise<UpdateResult> {
  const [current] = await db
    .select()
    .from(citySpots)
    .where(eq(citySpots.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const merged = normalizeLink({
    name: patch.name ?? current.name,
    description:
      patch.description === undefined ? current.description : patch.description,
    posX: patch.posX ?? current.posX,
    posY: patch.posY ?? current.posY,
    posZ: patch.posZ ?? current.posZ,
    scale: patch.scale ?? current.scale,
    colorHex: patch.colorHex === undefined ? current.colorHex : patch.colorHex,
    modelId: patch.modelId === undefined ? current.modelId : patch.modelId,
    linkType:
      patch.linkType === undefined
        ? (current.linkType as AdminSpot["linkType"])
        : patch.linkType,
    linkId: patch.linkId === undefined ? current.linkId : patch.linkId,
    linkUrl: patch.linkUrl === undefined ? current.linkUrl : patch.linkUrl,
    status: patch.status ?? toStatus(current.status),
  } satisfies SpotFields);
  const [issue] = spotIssues(merged);
  if (issue) return { status: "invalid", error: issue.message };

  const publishing =
    patch.status === "published" && current.status !== "published";
  const linkChanged =
    merged.linkType !== current.linkType || merged.linkId !== current.linkId;
  const error =
    (merged.modelId && (publishing || merged.modelId !== current.modelId)
      ? await checkModel(db, merged.modelId)
      : null) ??
    (publishing || linkChanged ? await checkLink(db, merged) : null);
  if (error) return { status: "invalid", error };

  await db.update(citySpots).set(merged).where(eq(citySpots.id, id));
  return { status: "ok", spot: (await getSpot(db, id))! };
}

export type DeleteResult = { status: "deleted" } | { status: "not_found" };

/** A spot can be deleted in any status: it only points at its model and target, nothing points at it. */
export async function deleteSpot(
  db: CityDb,
  id: string,
): Promise<DeleteResult> {
  const rows = await db
    .delete(citySpots)
    .where(eq(citySpots.id, id))
    .returning({ id: citySpots.id });
  return { status: rows.length > 0 ? "deleted" : "not_found" };
}
