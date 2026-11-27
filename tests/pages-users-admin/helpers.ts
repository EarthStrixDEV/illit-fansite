import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

type AnyDb = ReturnType<typeof drizzle<typeof schema>>;

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T, D = AnyDb>(
  pg: PGlite,
  userId: string | null,
  fn: (db: D) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as D),
  );
}

export const ADMIN = "u-admin";
export const ADMIN2 = "u-admin-2";
export const EDITOR = "u-editor";
export const FAN = "u-fan";

/** Two admins, an editor and a fan. Created oldest first so "newest first" is predictable. */
export async function seedUsers(pg: PGlite) {
  await pg.exec(`insert into profiles (id, display_name, role, created_at) values
    ('${ADMIN}', 'Ada Admin', 'admin', '2026-01-01T00:00:00Z'),
    ('${EDITOR}', 'Eddie Editor', 'editor', '2026-02-01T00:00:00Z'),
    ('${FAN}', 'Fran Fan', 'fan', '2026-03-01T00:00:00Z'),
    ('${ADMIN2}', null, 'admin', '2026-04-01T00:00:00Z')`);
}
