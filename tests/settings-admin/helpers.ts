import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { SettingsDb } from "@/lib/settings/admin-queries";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: SettingsDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as SettingsDb),
  );
}

export const ADMIN = "u-admin";
export const EDITOR = "u-editor";

export async function seedProfiles(pg: PGlite) {
  await pg.exec(`insert into profiles (id, display_name, role) values
    ('${ADMIN}', 'Admin', 'admin'), ('${EDITOR}', 'Editor', 'editor'), ('u-fan', 'Fan', 'fan')`);
}

/** Writes a raw row as the owner, so a test can store a value the schema would refuse. */
export async function putRaw(pg: PGlite, key: string, value: unknown) {
  await pg.query(
    `insert into site_settings (key, value) values ($1, $2::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [key, JSON.stringify(value)],
  );
}
