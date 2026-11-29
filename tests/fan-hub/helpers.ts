import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as Db),
  );
}

export const ALICE = "u-alice";
export const BOB = "u-bob";
export const BANNED = "u-banned";

/** Stable ids so a test can say which row it expects. */
const id = (prefix: string, n: number) =>
  `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const ID = {
  mediaAvatar: id("a", 1),
  mediaTeaserOpen: id("a", 2),
  mediaTeaserLocked: id("a", 3),
  mediaTeaserTodo: id("a", 4),
  memberA: id("b", 1),
  memberB: id("b", 2),
  memberDraft: id("b", 3),
  albumOld: id("c", 1),
  albumNew: id("c", 2),
  albumNoDate: id("c", 3),
  albumDraft: id("c", 4),
  cdPast: id("d", 1),
  cdSoon: id("d", 2),
  cdLater: id("d", 3),
  cdDraft: id("d", 4),
  room: id("e", 1),
};

const DAY = "interval '1 day'";

/**
 * A small published and unpublished world for the hub. Members: two published (one with a licensed avatar, one with
 * a bad color) and a draft. Releases: two dated and published, one without a date, one draft. Countdowns: a past one,
 * the next one (with four teaser entries and a live room), a later one and a draft.
 */
export async function seedHub(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values ('${ALICE}', 'Alice Sample', 'fan'), ('${BOB}', 'Bob Sample', 'fan');
    insert into profiles (id, display_name, role, is_banned) values ('${BANNED}', 'Banned Sample', 'fan', true);

    insert into media (id, path, url, mime_type, alt, credit, kind, license) values
      ('${ID.mediaAvatar}', 'photos/avatar.jpg', 'https://example.test/avatar.jpg', 'image/jpeg', 'Avatar alt', 'Credit A', 'photos', 'licensed'),
      ('${ID.mediaTeaserOpen}', 'graphics/open.jpg', 'https://example.test/open.jpg', 'image/jpeg', null, 'Credit T', 'graphics', 'licensed'),
      ('${ID.mediaTeaserLocked}', 'graphics/locked.jpg', 'https://example.test/locked.jpg', 'image/jpeg', null, 'Credit L', 'graphics', 'licensed'),
      ('${ID.mediaTeaserTodo}', 'graphics/todo.jpg', 'https://example.test/todo.jpg', 'image/jpeg', null, 'Credit Z', 'graphics', 'todo');

    insert into members (id, slug, stage_name, name_native, color_hex, avatar_id, sort_order, status) values
      ('${ID.memberA}', 'a', 'Member A', 'A-native', '#FFB3D1', '${ID.mediaAvatar}', 1, 'published'),
      ('${ID.memberB}', 'b', 'Member B', null, 'not-a-color', null, 2, 'published'),
      ('${ID.memberDraft}', 'c', 'Member Draft', null, '#000000', null, 3, 'draft');

    insert into albums (id, slug, title, album_type, release_date, theme_from, theme_to, status) values
      ('${ID.albumNew}', 'new', 'Release New', 'single_album', '2025-06-16', '#DCE6FF', 'bad', 'published'),
      ('${ID.albumOld}', 'old', 'Release Old', 'mini_album', '2024-03-25', '#FFE3EE', '#FF8CC0', 'published'),
      ('${ID.albumNoDate}', 'nodate', 'Release No Date', 'mini_album', null, null, null, 'published'),
      ('${ID.albumDraft}', 'draft', 'Release Draft', 'mini_album', '2026-01-01', null, null, 'draft');

    insert into countdowns (id, title, kind, target_at, teasers, status) values
      ('${ID.cdPast}', 'Past', 'comeback', now() - ${DAY}, '[]', 'published'),
      ('${ID.cdLater}', 'Later', 'comeback', now() + ${DAY} * 20, '[]', 'published'),
      ('${ID.cdDraft}', 'Draft', 'comeback', now() + ${DAY}, '[]', 'draft');
    insert into countdowns (id, title, kind, target_at, teasers, status) values
      ('${ID.cdSoon}', 'Soon', 'comeback', now() + ${DAY} * 5, jsonb_build_array(
        jsonb_build_object('label', 'Open', 'unlock_at', (now() - ${DAY})::text, 'media_id', '${ID.mediaTeaserOpen}'),
        jsonb_build_object('label', 'Locked', 'unlock_at', (now() + ${DAY})::text, 'media_id', '${ID.mediaTeaserLocked}'),
        jsonb_build_object('label', 'Unlicensed', 'unlock_at', (now() - ${DAY})::text, 'media_id', '${ID.mediaTeaserTodo}'),
        jsonb_build_object('label', 'No time', 'unlock_at', null, 'media_id', null),
        jsonb_build_object('nonsense', true)
      ), 'published');
    insert into live_rooms (id, countdown_id, opens_at, closes_at) values
      ('${ID.room}', '${ID.cdSoon}', now() + ${DAY} * 4, now() + ${DAY} * 6);
  `);
}
