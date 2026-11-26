import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { ScheduleDb } from "@/lib/schedule/admin-queries";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: ScheduleDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as ScheduleDb),
  );
}

export const EDITOR = "u-editor";
export const POSTER = "20000000-0000-4000-8000-000000000003";

/** An editor and a fan profile, and one poster image. */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`insert into profiles (id, display_name, role) values
    ('${EDITOR}', 'Editor', 'editor'), ('u-fan', 'Fan', 'fan')`);
  await pg.exec(`insert into media (id, path, url, mime_type, credit, license, alt) values
    ('${POSTER}', 'media/poster.webp', 'https://blob.test/media/poster.webp', 'image/webp', 'Fan Hub', 'own', 'Poster')`);
}
