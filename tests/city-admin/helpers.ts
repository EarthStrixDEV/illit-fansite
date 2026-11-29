import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { CityDb } from "@/lib/city/admin-queries";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: CityDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as CityDb),
  );
}

export const ADMIN = "u-admin";
export const EDITOR = "u-editor";
export const FAN = "u-fan";

export const MODEL_OK = "30000000-0000-4000-8000-000000000001";
export const MODEL_OK2 = "30000000-0000-4000-8000-000000000002";
export const MODEL_TODO = "30000000-0000-4000-8000-000000000003";
export const IMAGE = "30000000-0000-4000-8000-000000000004";
export const MODEL_MISSING = "30000000-0000-4000-8000-0000000000ff";

export const MEMBER = "40000000-0000-4000-8000-000000000001";
export const MEMBER_DRAFT = "40000000-0000-4000-8000-000000000002";
export const EVENT = "50000000-0000-4000-8000-000000000001";
export const POST = "60000000-0000-4000-8000-000000000001";
/** A well-formed id that no table has. */
export const NOBODY = "70000000-0000-4000-8000-000000000001";

/** Three profiles, two licensed models, one unlicensed model, one image, two members, an event and a post. */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ADMIN}', 'Admin', 'admin'), ('${EDITOR}', 'Editor', 'editor'), ('${FAN}', 'Fan', 'fan');
    insert into media (id, path, url, mime_type, kind, credit, license) values
      ('${MODEL_OK}', 'models/sample-a.glb', 'https://blob.test/a.glb', 'model/gltf-binary', 'models', 'Sample Studio', 'own'),
      ('${MODEL_OK2}', 'models/sample-b.glb', 'https://blob.test/b.glb', 'model/gltf-binary', 'models', 'Sample Studio', 'licensed'),
      ('${MODEL_TODO}', 'models/sample-c.glb', 'https://blob.test/c.glb', 'model/gltf-binary', 'models', 'Unknown', 'todo'),
      ('${IMAGE}', 'media/d.webp', 'https://blob.test/d.webp', 'image/webp', 'photos', 'Fan Hub', 'own');
    insert into members (id, slug, stage_name, color_hex, status) values
      ('${MEMBER}', 'sample-one', 'Sample Member One', '#B8C8FF', 'published'),
      ('${MEMBER_DRAFT}', 'sample-two', 'Sample Member Two', '#FFC8D8', 'draft');
    insert into events (id, title, event_type, starts_at, source_url, status) values
      ('${EVENT}', 'Sample Event', 'concert', '2030-01-15T10:00:00Z', 'https://example.com/event', 'published');
    insert into posts (id, slug, title, status, published_at) values
      ('${POST}', 'sample-post', 'Sample Post', 'draft', null);
  `);
}

/** A spot inserted by the owner (no RLS), for tests that need rows without going through the API. */
export async function insertSpot(
  pg: PGlite,
  over: {
    id?: string;
    name?: string;
    status?: "draft" | "published" | "archived";
    modelId?: string | null;
    linkType?: string | null;
    linkId?: string | null;
    linkUrl?: string | null;
    posX?: number;
  } = {},
): Promise<string> {
  const {
    rows: [row],
  } = await pg.query<{ id: string }>(
    `insert into city_spots (id, name, pos_x, pos_y, pos_z, model_id, link_type, link_id, link_url, status)
     values (coalesce($1::uuid, gen_random_uuid()), $2, $3, 5, 0, $4, $5, $6, $7, $8) returning id`,
    [
      over.id ?? null,
      over.name ?? "Sample Spot",
      over.posX ?? 5,
      over.modelId ?? null,
      over.linkType ?? null,
      over.linkId ?? null,
      over.linkUrl ?? null,
      over.status ?? "draft",
    ],
  );
  return row.id;
}
