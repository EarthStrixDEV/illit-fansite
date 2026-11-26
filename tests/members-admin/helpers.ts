import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { MembersDb } from "@/lib/members/admin-queries";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: MembersDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as MembersDb),
  );
}

export const EDITOR = "u-editor";
export const AVATAR = "20000000-0000-4000-8000-000000000001";
export const COVER = "20000000-0000-4000-8000-000000000002";

/** An editor and a fan profile, and two media rows the members can use as avatar and cover. */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`insert into profiles (id, display_name, role) values
    ('${EDITOR}', 'Editor', 'editor'), ('u-fan', 'Fan', 'fan')`);
  await pg.exec(`insert into media (id, path, url, mime_type, credit, license, alt) values
    ('${AVATAR}', 'media/a.webp', 'https://blob.test/media/a.webp', 'image/webp', 'Fan Hub', 'own', 'A'),
    ('${COVER}', 'media/b.webp', 'https://blob.test/media/b.webp', 'image/webp', 'Fan Hub', 'own', 'B')`);
}
