import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

/** A real Postgres (PGlite) with every drizzle/*.sql applied by the owner, like `npm run db:migrate`. */
export async function createMigratedDb(): Promise<PGlite> {
  const db = new PGlite();
  const dir = path.join(process.cwd(), "drizzle");
  const files = (await readdir(dir))
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort();
  for (const file of files)
    await db.exec(await readFile(path.join(dir, file), "utf8"));
  return db;
}

/**
 * Mirrors withUser(): one transaction on the `site_app` role with app.user_id set.
 * The transaction commits when `fn` returns and rolls back when it throws.
 */
export function as<T>(
  db: PGlite,
  userId: string | null,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec("set local role site_app");
    await tx.query("select set_config('app.user_id', $1, true)", [
      userId ?? "",
    ]);
    return fn(tx);
  });
}
