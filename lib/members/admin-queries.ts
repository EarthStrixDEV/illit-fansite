// Admin Members queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one, and a
// nested db.transaction() on that connection would COMMIT it early. So every write here is atomic
// only when the caller runs it in one transaction (withUser does; tests use the same shape).
import { asc, eq, sql } from "drizzle-orm";
import {
  alias,
  type PgDatabase,
  type PgQueryResultHKT,
} from "drizzle-orm/pg-core";
import { media, memberFacts, members } from "../db/schema";
import type * as schema from "../db/schema";
import type { CreateMember, FactInput, PatchMember } from "./admin-schema";
import { completeness, type AdminMember } from "./admin-view";

export type MembersDb = PgDatabase<PgQueryResultHKT, typeof schema>;

type MemberRow = typeof members.$inferSelect;
type FactRow = typeof memberFacts.$inferSelect;

function toAdmin(
  row: MemberRow,
  avatarUrl: string | null,
  coverUrl: string | null,
  facts: FactRow[],
): AdminMember {
  const mapped = facts.map((f) => ({
    id: f.id,
    label: f.label,
    value: f.value,
    sourceUrl: f.sourceUrl,
  }));
  return {
    id: row.id,
    slug: row.slug,
    stageName: row.stageName,
    nameNative: row.nameNative,
    realName: row.realName,
    birthDate: row.birthDate,
    nationality: row.nationality,
    position: row.position ?? [],
    colorHex: row.colorHex,
    bio: row.bio,
    avatarId: row.avatarId,
    avatarUrl,
    coverId: row.coverId,
    coverUrl,
    sortOrder: row.sortOrder,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
    facts: mapped,
    completeness: completeness({
      ...row,
      position: row.position ?? [],
      facts: mapped,
    }),
  };
}

/** Members in site order (or just `id`), each with its facts in order and its completeness. */
async function load(db: MembersDb, id?: string): Promise<AdminMember[]> {
  const avatar = alias(media, "avatar");
  const cover = alias(media, "cover");
  const [rows, facts] = await Promise.all([
    db
      .select({ m: members, avatarUrl: avatar.url, coverUrl: cover.url })
      .from(members)
      .leftJoin(avatar, eq(avatar.id, members.avatarId))
      .leftJoin(cover, eq(cover.id, members.coverId))
      .where(id ? eq(members.id, id) : undefined)
      .orderBy(asc(members.sortOrder), asc(members.stageName), asc(members.id)),
    db
      .select()
      .from(memberFacts)
      .where(id ? eq(memberFacts.memberId, id) : undefined)
      .orderBy(asc(memberFacts.sortOrder), asc(memberFacts.id)),
  ]);
  return rows.map((r) =>
    toAdmin(
      r.m,
      r.avatarUrl,
      r.coverUrl,
      facts.filter((f) => f.memberId === r.m.id),
    ),
  );
}

export const listMembers = (db: MembersDb) => load(db);

export async function getMember(
  db: MembersDb,
  id: string,
): Promise<AdminMember | null> {
  return (await load(db, id))[0] ?? null;
}

async function insertFacts(
  db: MembersDb,
  memberId: string,
  facts: FactInput[],
) {
  if (facts.length === 0) return;
  await db.insert(memberFacts).values(
    facts.map((f, i) => ({
      memberId,
      label: f.label,
      value: f.value,
      sourceUrl: f.sourceUrl,
      sortOrder: i,
    })),
  );
}

/** New members go to the end of the list. */
export async function createMember(
  db: MembersDb,
  input: CreateMember,
): Promise<AdminMember> {
  const { facts, ...fields } = input;
  const [{ next }] = await db
    .select({ next: sql<number>`coalesce(max(${members.sortOrder}), -1) + 1` })
    .from(members);
  const [row] = await db
    .insert(members)
    .values({ ...fields, sortOrder: next })
    .returning({ id: members.id });
  // After the member row: a published member then checks every fact it is saved with.
  await insertFacts(db, row.id, facts);
  return (await getMember(db, row.id))!;
}

export type UpdateResult =
  | { status: "ok"; member: AdminMember; previousSlug: string }
  | { status: "not_found" };

/**
 * Change member fields and, when `facts` is present, replace the whole fact list (in the order given).
 * The member row is locked first. The two writes are ordered so the database's source rule sees the
 * right state: a member that is leaving "published" changes status first, any other change saves the
 * facts first (so a member can be published together with the facts that earn it).
 */
export async function updateMember(
  db: MembersDb,
  id: string,
  patch: PatchMember,
): Promise<UpdateResult> {
  const [current] = await db
    .select({ slug: members.slug, status: members.status })
    .from(members)
    .where(eq(members.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const { facts, ...fields } = patch;
  const leavingPublished =
    current.status === "published" &&
    fields.status !== undefined &&
    fields.status !== "published";

  // Always runs, so a facts-only edit still bumps updated_at (and updated_by, by trigger).
  const saveFields = () =>
    db
      .update(members)
      .set({ ...fields, updatedAt: sql`now()` })
      .where(eq(members.id, id));
  const saveFacts = async () => {
    if (!facts) return;
    await db.delete(memberFacts).where(eq(memberFacts.memberId, id));
    await insertFacts(db, id, facts);
  };

  if (leavingPublished) {
    await saveFields();
    await saveFacts();
  } else {
    await saveFacts();
    await saveFields();
  }

  return {
    status: "ok",
    member: (await getMember(db, id))!,
    previousSlug: current.slug,
  };
}

export type DeleteResult =
  | { status: "deleted"; slug: string }
  | { status: "published" }
  | { status: "not_found" };

/** Only a draft or archived member can be deleted; a published one must be archived first. Facts cascade. */
export async function deleteMember(
  db: MembersDb,
  id: string,
): Promise<DeleteResult> {
  const [row] = await db
    .select({ slug: members.slug, status: members.status })
    .from(members)
    .where(eq(members.id, id))
    .for("update");
  if (!row) return { status: "not_found" };
  if (row.status === "published") return { status: "published" };
  await db.delete(members).where(eq(members.id, id));
  return { status: "deleted", slug: row.slug };
}

export type ReorderResult = { status: "ok" } | { status: "mismatch" };

/**
 * Set `sort_order` for the whole list in one statement. `ids` must be every member, so a stale
 * list (a member added or deleted meanwhile) is refused instead of silently half-applied.
 */
export async function reorderMembers(
  db: MembersDb,
  ids: string[],
): Promise<ReorderResult> {
  const existing = await db
    .select({ id: members.id })
    .from(members)
    .for("update");
  const known = new Set(existing.map((r) => r.id));
  if (known.size !== ids.length || !ids.every((id) => known.has(id)))
    return { status: "mismatch" };

  const values = sql.join(
    ids.map((id, i) => sql`(${id}::uuid, ${i}::int)`),
    sql`, `,
  );
  await db.execute(
    sql`update members m set sort_order = v.ord from (values ${values}) as v(id, ord) where m.id = v.id`,
  );
  return { status: "ok" };
}
