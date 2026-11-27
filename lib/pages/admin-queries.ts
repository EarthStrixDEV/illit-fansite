// Admin Pages queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
import { asc, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { pages } from "../db/schema";
import type * as schema from "../db/schema";
import type { CreatePage, PatchPage } from "./admin-schema";
import type { AdminPage } from "./admin-view";

export type PagesDb = PgDatabase<PgQueryResultHKT, typeof schema>;

const toAdminPage = (row: typeof pages.$inferSelect): AdminPage => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  bodyMd: row.bodyMd,
  status: row.status,
  updatedAt: row.updatedAt.toISOString(),
});

/** Every page by title. There are only a handful, so the body comes with the list. */
export async function listPages(db: PagesDb): Promise<AdminPage[]> {
  const rows = await db
    .select()
    .from(pages)
    .orderBy(asc(pages.title), asc(pages.slug));
  return rows.map(toAdminPage);
}

export async function getPage(
  db: PagesDb,
  id: string,
): Promise<AdminPage | null> {
  const [row] = await db.select().from(pages).where(eq(pages.id, id));
  return row ? toAdminPage(row) : null;
}

/** Throws the database's unique violation (23505) when the slug is taken; see writeFailure. */
export async function createPage(
  db: PagesDb,
  input: CreatePage,
): Promise<AdminPage> {
  const [row] = await db.insert(pages).values(input).returning();
  return toAdminPage(row);
}

export type UpdateResult =
  { status: "ok"; page: AdminPage } | { status: "not_found" };

/** Change fields of one page. Throws 23505 when a new slug is taken. */
export async function updatePage(
  db: PagesDb,
  id: string,
  patch: PatchPage,
): Promise<UpdateResult> {
  const [row] = await db
    .update(pages)
    .set({ ...patch, updatedAt: sql`now()` })
    .where(eq(pages.id, id))
    .returning();
  return row
    ? { status: "ok", page: toAdminPage(row) }
    : { status: "not_found" };
}

export type DeleteResult =
  { status: "deleted" } | { status: "published" } | { status: "not_found" };

/** Only a draft or archived page can be deleted; a published one must be archived first. */
export async function deletePage(
  db: PagesDb,
  id: string,
): Promise<DeleteResult> {
  const [row] = await db
    .select({ status: pages.status })
    .from(pages)
    .where(eq(pages.id, id))
    .for("update");
  if (!row) return { status: "not_found" };
  if (row.status === "published") return { status: "published" };
  await db.delete(pages).where(eq(pages.id, id));
  return { status: "deleted" };
}
