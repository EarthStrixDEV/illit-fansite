import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { ReleasesDb } from "@/lib/music/admin-queries";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: ReleasesDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as ReleasesDb),
  );
}

export const EDITOR = "u-editor";
export const COVER = "20000000-0000-4000-8000-000000000002";
export const YUNAH = "10000000-0000-4000-8000-000000000001";
export const MINJU = "10000000-0000-4000-8000-000000000002";

/** An editor and a fan profile, one cover image and two members to put on tracks. */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`insert into profiles (id, display_name, role) values
    ('${EDITOR}', 'Editor', 'editor'), ('u-fan', 'Fan', 'fan')`);
  await pg.exec(`insert into media (id, path, url, mime_type, credit, license, alt) values
    ('${COVER}', 'media/cover.webp', 'https://blob.test/media/cover.webp', 'image/webp', 'Fan Hub', 'own', 'Cover')`);
  await pg.exec(`insert into members (id, slug, stage_name, color_hex) values
    ('${YUNAH}', 'yunah', 'Yunah', '#FFB3D1'), ('${MINJU}', 'minju', 'Minju', '#B8C8FF')`);
}
