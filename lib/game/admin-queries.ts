// Admin Game (quiz question) queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies: only editors may write) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one. Every function
// checks what it needs BEFORE its first write and returns a failure result, so a result that is not "ok" leaves
// nothing behind. Only rows of kind 'quiz' are touched.
import { and, asc, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { gameItems } from "../db/schema";
import type * as schema from "../db/schema";
import type { CreateQuestion, PatchQuestion } from "./admin-schema";
import { MAX_QUESTIONS, activeIssue, type AdminQuestion } from "./admin-view";
import { QUIZ_KIND, parseQuiz } from "./types";

export type GameDb = PgDatabase<PgQueryResultHKT, typeof schema>;

const isQuiz = eq(gameItems.kind, QUIZ_KIND);

const toAdmin = (row: typeof gameItems.$inferSelect): AdminQuestion => {
  const base = { id: row.id, sortOrder: row.sortOrder, isActive: row.isActive };
  const quiz = parseQuiz(row.payload);
  return quiz
    ? { ...base, broken: false, quiz }
    : { ...base, broken: true, raw: row.payload };
};

/** Questions in play order (or just `id`). A row whose payload fails the quiz schema comes back flagged broken. */
async function load(db: GameDb, id?: string): Promise<AdminQuestion[]> {
  const rows = await db
    .select()
    .from(gameItems)
    .where(id ? and(isQuiz, eq(gameItems.id, id)) : isQuiz)
    .orderBy(asc(gameItems.sortOrder), asc(gameItems.id));
  return rows.map(toAdmin);
}

export const listQuestions = (db: GameDb) => load(db);

export async function getQuestion(
  db: GameDb,
  id: string,
): Promise<AdminQuestion | null> {
  return (await load(db, id))[0] ?? null;
}

/** Serializes writes that depend on the whole list (the cap, the next sort order, reordering) until commit. */
async function lockList(db: GameDb) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext('game_items'))`);
}

export type CreateResult =
  | { status: "ok"; question: AdminQuestion }
  /** 409: the quiz already has MAX_QUESTIONS questions. */
  | { status: "full" };

/** New questions go to the end of the list. */
export async function createQuestion(
  db: GameDb,
  input: CreateQuestion,
): Promise<CreateResult> {
  await lockList(db);
  const [{ count, next }] = await db
    .select({
      count: sql<number>`count(*)::int`,
      next: sql<number>`coalesce(max(${gameItems.sortOrder}), -1) + 1`,
    })
    .from(gameItems)
    .where(isQuiz);
  if (count >= MAX_QUESTIONS) return { status: "full" };

  const [row] = await db
    .insert(gameItems)
    .values({
      kind: QUIZ_KIND,
      payload: input.payload,
      isActive: input.isActive,
      sortOrder: next,
    })
    .returning({ id: gameItems.id });
  return { status: "ok", question: (await getQuestion(db, row.id))! };
}

export type UpdateResult =
  | { status: "ok"; question: AdminQuestion }
  | { status: "not_found" }
  /** 400: the saved result would break a rule (active without a source, or a broken payload kept active). */
  | { status: "invalid"; error: string };

/**
 * Change one question. The active-needs-a-source rule runs on the saved result, so a PATCH that only switches the
 * question on still needs the source it already has, and one that drops the source of an active question is
 * refused. Deactivating is always allowed, which is how a broken or source-less question is taken off the game.
 */
export async function updateQuestion(
  db: GameDb,
  id: string,
  patch: PatchQuestion,
): Promise<UpdateResult> {
  const [current] = await db
    .select()
    .from(gameItems)
    .where(and(isQuiz, eq(gameItems.id, id)))
    .for("update");
  if (!current) return { status: "not_found" };

  const payload = patch.payload ?? parseQuiz(current.payload);
  const isActive = patch.isActive ?? current.isActive;
  if (isActive && !payload)
    return {
      status: "invalid",
      error:
        "This question is broken. Fix it or save it as inactive before it can be active.",
    };
  const problem = activeIssue(isActive, payload?.sourceUrl);
  if (problem) return { status: "invalid", error: problem };

  await db
    .update(gameItems)
    .set({
      ...(patch.payload ? { payload: patch.payload } : {}),
      ...(patch.isActive === undefined ? {} : { isActive: patch.isActive }),
    })
    .where(eq(gameItems.id, id));
  return { status: "ok", question: (await getQuestion(db, id))! };
}

export type DeleteResult = { status: "deleted" } | { status: "not_found" };

/** Scores keep no reference to a question, so a question can be deleted in any state. */
export async function deleteQuestion(
  db: GameDb,
  id: string,
): Promise<DeleteResult> {
  const rows = await db
    .delete(gameItems)
    .where(and(isQuiz, eq(gameItems.id, id)))
    .returning({ id: gameItems.id });
  return { status: rows.length > 0 ? "deleted" : "not_found" };
}

export type ReorderResult = { status: "ok" } | { status: "mismatch" };

/**
 * Set `sort_order` for the whole list in one statement. `ids` must be every question, so a stale list
 * (a question added or deleted meanwhile) is refused instead of silently half-applied.
 */
export async function reorderQuestions(
  db: GameDb,
  ids: string[],
): Promise<ReorderResult> {
  await lockList(db);
  const existing = await db
    .select({ id: gameItems.id })
    .from(gameItems)
    .where(isQuiz)
    .for("update");
  const known = new Set(existing.map((r) => r.id));
  if (known.size !== ids.length || !ids.every((id) => known.has(id)))
    return { status: "mismatch" };

  const values = sql.join(
    ids.map((id, i) => sql`(${id}::uuid, ${i}::int)`),
    sql`, `,
  );
  await db.execute(
    sql`update game_items g set sort_order = v.ord from (values ${values}) as v(id, ord) where g.id = v.id and g.kind = ${QUIZ_KIND}`,
  );
  return { status: "ok" };
}
