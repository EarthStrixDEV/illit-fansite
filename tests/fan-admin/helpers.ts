import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { FanDb } from "@/lib/fan/admin-queries";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: FanDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as FanDb),
  );
}

export const ADMIN = "u-admin";
export const EDITOR = "u-editor";
export const FAN = "u-fan";
export const FAN2 = "u-fan2";

export const IMG_OK = "20000000-0000-4000-8000-000000000001";
export const IMG_OK2 = "20000000-0000-4000-8000-000000000002";
export const IMG_TODO = "20000000-0000-4000-8000-000000000004";
export const NOT_IMAGE = "20000000-0000-4000-8000-000000000005";
export const MODEL_OK = "20000000-0000-4000-8000-000000000006";
export const MODEL_TODO = "20000000-0000-4000-8000-000000000007";
export const IMG_MISSING = "20000000-0000-4000-8000-0000000000ff";

export const ALBUM_PUB = "30000000-0000-4000-8000-000000000001";
export const ALBUM_DRAFT = "30000000-0000-4000-8000-000000000002";
export const MEMBER_PUB = "40000000-0000-4000-8000-000000000001";
export const MEMBER_PUB2 = "40000000-0000-4000-8000-000000000002";
export const MEMBER_DRAFT = "40000000-0000-4000-8000-000000000003";
export const MISSING = "00000000-0000-4000-8000-000000000000";

/**
 * Four profiles, media (two usable images, an unlicensed one, a non-image, a licensed and an unlicensed model),
 * two albums (one draft) and five members (one draft: the "set" action must still cover all five).
 */
export async function seedBasics(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ADMIN}', 'Admin', 'admin'), ('${EDITOR}', 'Editor', 'editor'),
      ('${FAN}', 'Fan One', 'fan'), ('${FAN2}', null, 'fan');
    insert into media (id, path, url, mime_type, kind, credit, license, alt) values
      ('${IMG_OK}', 'media/a.webp', 'https://blob.test/a.webp', 'image/webp', 'graphics', 'Fan Hub', 'own', 'Sample alt'),
      ('${IMG_OK2}', 'media/b.webp', 'https://blob.test/b.webp', 'image/webp', 'graphics', 'Fan Hub', 'licensed', null),
      ('${IMG_TODO}', 'media/d.webp', 'https://blob.test/d.webp', 'image/webp', 'graphics', 'Unknown', 'todo', 'Sample alt'),
      ('${NOT_IMAGE}', 'media/e.pdf', 'https://blob.test/e.pdf', 'application/pdf', 'graphics', 'Fan Hub', 'own', null),
      ('${MODEL_OK}', 'models/lamp.glb', 'https://blob.test/lamp.glb', 'model/gltf-binary', 'models', 'Fan Hub', 'own', null),
      ('${MODEL_TODO}', 'models/rug.glb', 'https://blob.test/rug.glb', 'model/gltf-binary', 'models', 'Unknown', 'todo', null);
    insert into albums (id, slug, title, album_type, status, release_date) values
      ('${ALBUM_PUB}', 'sample-one', 'Sample One', 'mini_album', 'published', '2025-01-01'),
      ('${ALBUM_DRAFT}', 'sample-two', 'Sample Two', 'mini_album', 'draft', null);
  `);
  await seedMembers(pg);
}

/** Five members, the third one a draft. */
export async function seedMembers(pg: PGlite) {
  await pg.exec(`
    insert into members (id, slug, stage_name, color_hex, sort_order, status) values
      ('${MEMBER_PUB}', 'm1', 'Member One', '#f7b6d2', 0, 'published'),
      ('${MEMBER_PUB2}', 'm2', 'Member Two', '#b6d4f7', 1, 'published'),
      ('${MEMBER_DRAFT}', 'm3', 'Member Three', '#d6f7b6', 2, 'draft'),
      ('40000000-0000-4000-8000-000000000004', 'm4', 'Member Four', '#f7e6b6', 3, 'published'),
      ('40000000-0000-4000-8000-000000000005', 'm5', 'Member Five', '#d6b6f7', 4, 'published');
  `);
}

const DAY = 24 * 3_600_000;
export const inDays = (n: number) =>
  new Date(Date.now() + n * DAY).toISOString();

/** A countdown inserted by the owner (no RLS), for tests that need rows without going through the API. */
export async function insertCountdown(
  pg: PGlite,
  over: {
    id?: string;
    title?: string;
    targetAt?: string;
    status?: "draft" | "published";
  } = {},
): Promise<string> {
  const {
    rows: [row],
  } = await pg.query<{ id: string }>(
    `insert into countdowns (id, title, kind, target_at, status)
     values (coalesce($1::uuid, gen_random_uuid()), $2, 'comeback', $3, $4) returning id`,
    [
      over.id ?? null,
      over.title ?? "Sample countdown",
      over.targetAt ?? inDays(10),
      over.status ?? "draft",
    ],
  );
  return row.id;
}

/** A live room (slow mode off, so tests can post several messages as one fan). */
export async function insertRoom(
  pg: PGlite,
  countdownId: string,
  over: { opensAt?: string; closesAt?: string; slow?: number } = {},
): Promise<string> {
  const {
    rows: [row],
  } = await pg.query<{ id: string }>(
    `insert into live_rooms (countdown_id, opens_at, closes_at, slow_mode_sec)
     values ($1, $2, $3, $4) returning id`,
    [
      countdownId,
      over.opensAt ?? inDays(-1),
      over.closesAt ?? inDays(1),
      over.slow ?? 0,
    ],
  );
  return row.id;
}

/** A chat message inserted by the owner. */
export async function insertMessage(
  pg: PGlite,
  roomId: string,
  userId: string,
  body: string,
  hidden = false,
): Promise<number> {
  const {
    rows: [row],
  } = await pg.query<{ id: number }>(
    `insert into live_messages (room_id, user_id, body, is_hidden) values ($1, $2, $3, $4) returning id`,
    [roomId, userId, body, hidden],
  );
  return Number(row.id);
}
