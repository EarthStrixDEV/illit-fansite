// Admin Users queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
//
// Roles and bans are changed only through the SQL functions app.set_user_role / app.set_user_banned: they
// check app.is_admin() and protect the last active admin. A function that raises would abort the surrounding
// transaction, so each call runs in a savepoint: on failure only that call is rolled back and the failure is
// returned as a result.
import { desc, eq, ilike, or, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { profiles } from "../db/schema";
import type * as schema from "../db/schema";
import {
  USERS_LIMIT,
  type AdminUser,
  type AdminUserList,
  type UserRole,
} from "./admin-view";

export type UsersDb = PgDatabase<PgQueryResultHKT, typeof schema>;

const toAdminUser = (row: typeof profiles.$inferSelect): AdminUser => ({
  id: row.id,
  displayName: row.displayName,
  role: row.role,
  isBanned: row.isBanned,
  createdAt: row.createdAt.toISOString(),
});

/** Escapes LIKE wildcards so a search for "100%" finds that text, not everything. */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

/** Users newest first whose display name or id contains `q` (blank matches everyone), at most `limit`. */
export async function listUsers(
  db: UsersDb,
  { q = "", limit = USERS_LIMIT }: { q?: string; limit?: number } = {},
): Promise<AdminUserList> {
  const term = q.trim();
  const rows = await db
    .select()
    .from(profiles)
    .where(
      term
        ? or(
            ilike(profiles.displayName, likePattern(term)),
            ilike(profiles.id, likePattern(term)),
          )
        : undefined,
    )
    .orderBy(desc(profiles.createdAt), desc(profiles.id))
    .limit(limit + 1);
  return {
    items: rows.slice(0, limit).map(toAdminUser),
    truncated: rows.length > limit,
    limit,
  };
}

export type ChangeResult =
  | { status: "ok"; user: AdminUser }
  | { status: "not_found" }
  | { status: "forbidden" }
  | { status: "conflict"; message: string };

type PgErrorLike = { code?: unknown; message?: unknown };

/** The first Postgres error (a 5-character SQLSTATE `code`) in `e` or its `cause` chain. */
function pgError(e: unknown): { code: string; message: string } | null {
  let cur: unknown = e;
  for (let depth = 0; depth < 5 && cur && typeof cur === "object"; depth++) {
    const { code, message } = cur as PgErrorLike;
    if (typeof code === "string" && code.length === 5)
      return { code, message: typeof message === "string" ? message : "" };
    cur = (cur as { cause?: unknown }).cause;
  }
  return null;
}

async function change(
  db: UsersDb,
  id: string,
  run: () => Promise<unknown>,
): Promise<ChangeResult> {
  const [before] = await db.select().from(profiles).where(eq(profiles.id, id));
  if (!before) return { status: "not_found" };
  await db.execute(sql`savepoint change_user`);
  try {
    await run();
    await db.execute(sql`release savepoint change_user`);
  } catch (e) {
    await db.execute(sql`rollback to savepoint change_user`);
    const err = pgError(e);
    if (err?.code === "42501") return { status: "forbidden" };
    if (err?.code === "23514")
      return { status: "conflict", message: err.message };
    throw e;
  }
  const [after] = await db.select().from(profiles).where(eq(profiles.id, id));
  return { status: "ok", user: toAdminUser(after) };
}

export function setRole(
  db: UsersDb,
  id: string,
  role: UserRole,
): Promise<ChangeResult> {
  return change(db, id, () =>
    db.execute(sql`select app.set_user_role(${id}, ${role}::user_role)`),
  );
}

export function setBanned(
  db: UsersDb,
  id: string,
  banned: boolean,
): Promise<ChangeResult> {
  return change(db, id, () =>
    db.execute(sql`select app.set_user_banned(${id}, ${banned})`),
  );
}
