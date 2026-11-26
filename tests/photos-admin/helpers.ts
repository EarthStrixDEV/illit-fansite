import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { PhotosDb } from "@/lib/photos/admin-queries";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: PhotosDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as PhotosDb),
  );
}

export const EDITOR = "u-editor";
/** Alt text and a real license: can be published. */
export const READY = "30000000-0000-4000-8000-000000000001";
/** No alt text. */
export const NO_ALT = "30000000-0000-4000-8000-000000000002";
/** Alt text but the license is still TODO. */
export const TODO_LICENSE = "30000000-0000-4000-8000-000000000003";
export const MEMBER_A = "40000000-0000-4000-8000-000000000001";
export const MEMBER_B = "40000000-0000-4000-8000-000000000002";
export const ALBUM = "50000000-0000-4000-8000-000000000001";
export const MISSING = "00000000-0000-4000-8000-000000000000";

/** An editor and a fan, three media files, two members and one album. */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`insert into profiles (id, display_name, role) values
    ('${EDITOR}', 'Editor', 'editor'), ('u-fan', 'Fan', 'fan')`);
  await pg.exec(`insert into media (id, path, url, mime_type, credit, license, alt) values
    ('${READY}', 'media/ready.webp', 'https://blob.test/ready.webp', 'image/webp', 'Fan Hub', 'own', 'Yunah on stage'),
    ('${NO_ALT}', 'media/no-alt.webp', 'https://blob.test/no-alt.webp', 'image/webp', 'Fan Hub', 'own', null),
    ('${TODO_LICENSE}', 'media/todo.webp', 'https://blob.test/todo.webp', 'image/webp', 'Fan Hub', 'todo', 'Moka waving')`);
  await pg.exec(`insert into members (id, slug, stage_name, color_hex) values
    ('${MEMBER_A}', 'yunah', 'Yunah', '#FFB3D1'),
    ('${MEMBER_B}', 'minju', 'Minju', '#B8C8FF')`);
  await pg.exec(`insert into albums (id, slug, title, album_type) values
    ('${ALBUM}', 'super-real-me', 'SUPER REAL ME', 'mini_album')`);
}
