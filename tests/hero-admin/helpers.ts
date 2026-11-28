import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { HeroDb } from "@/lib/hero/admin-queries";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: HeroDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as HeroDb),
  );
}

export const ADMIN = "u-admin";
export const EDITOR = "u-editor";
export const FAN = "u-fan";

export const IMG_OK = "20000000-0000-4000-8000-000000000001";
export const IMG_OK2 = "20000000-0000-4000-8000-000000000002";
export const IMG_NO_ALT = "20000000-0000-4000-8000-000000000003";
export const IMG_TODO = "20000000-0000-4000-8000-000000000004";
export const NOT_IMAGE = "20000000-0000-4000-8000-000000000005";
export const IMG_MISSING = "20000000-0000-4000-8000-0000000000ff";

/** Three profiles, two usable images, one without alt text, one unlicensed, and one file that is not an image. */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ADMIN}', 'Admin', 'admin'), ('${EDITOR}', 'Editor', 'editor'), ('${FAN}', 'Fan', 'fan');
    insert into media (id, path, url, mime_type, credit, license, alt) values
      ('${IMG_OK}', 'media/a.webp', 'https://blob.test/a.webp', 'image/webp', 'Fan Hub', 'own', 'Sample alt'),
      ('${IMG_OK2}', 'media/b.webp', 'https://blob.test/b.webp', 'image/webp', 'Fan Hub', 'licensed', 'Second alt'),
      ('${IMG_NO_ALT}', 'media/c.webp', 'https://blob.test/c.webp', 'image/webp', 'Fan Hub', 'press', null),
      ('${IMG_TODO}', 'media/d.webp', 'https://blob.test/d.webp', 'image/webp', 'Unknown', 'todo', 'Sample alt'),
      ('${NOT_IMAGE}', 'media/e.glb', 'https://blob.test/e.glb', 'model/gltf-binary', 'Fan Hub', 'own', 'Sample alt');
  `);
}

/** A slide inserted by the owner (no RLS), for tests that need rows without going through the API. */
export async function insertSlide(
  pg: PGlite,
  over: {
    id?: string;
    imageId?: string;
    headline?: string | null;
    status?: "draft" | "published" | "archived";
    sortOrder?: number;
    showFrom?: string | null;
    showUntil?: string | null;
  } = {},
): Promise<string> {
  const {
    rows: [row],
  } = await pg.query<{ id: string }>(
    `insert into hero_slides (id, image_id, headline, status, sort_order, show_from, show_until)
     values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7) returning id`,
    [
      over.id ?? null,
      over.imageId ?? IMG_OK,
      over.headline ?? null,
      over.status ?? "draft",
      over.sortOrder ?? 0,
      over.showFrom ?? null,
      over.showUntil ?? null,
    ],
  );
  return row.id;
}
