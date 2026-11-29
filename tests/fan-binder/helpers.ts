import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db/client";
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

/** Like adminDb(): the owner, which RLS does not apply to. */
export const ownerDb = (pg: PGlite) => drizzle(pg, { schema }) as unknown as Db;

export const ALICE = "u-alice";
export const BOB = "u-bob";
export const CARA = "u-cara";
export const NONAME = "u-noname";
export const BANNED = "u-banned";

export const ID = {
  albumNew: "a0000000-0000-4000-8000-000000000001",
  albumOld: "a0000000-0000-4000-8000-000000000002",
  albumDraft: "a0000000-0000-4000-8000-000000000003",
  albumEmpty: "a0000000-0000-4000-8000-000000000004",
  m1: "b0000000-0000-4000-8000-000000000001",
  m2: "b0000000-0000-4000-8000-000000000002",
  mDraft: "b0000000-0000-4000-8000-000000000003",
  /** new album: m1 ver A, m2 ver A, m1 ver B (published) */
  pc1: "c0000000-0000-4000-8000-000000000001",
  pc2: "c0000000-0000-4000-8000-000000000002",
  pc3: "c0000000-0000-4000-8000-000000000003",
  /** draft card of a published member */
  pcDraft: "c0000000-0000-4000-8000-000000000004",
  /** published card of a draft member */
  pcDraftMember: "c0000000-0000-4000-8000-000000000005",
  /** old album */
  pcOld: "c0000000-0000-4000-8000-000000000006",
  mediaLicensed: "d0000000-0000-4000-8000-000000000001",
  mediaTodo: "d0000000-0000-4000-8000-000000000002",
};

/** Obviously fake data (Sample EP, Sample Member): nothing here is real member or release information. */
export async function seedFixture(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ALICE}', 'Alice Sample', 'fan'), ('${BOB}', 'Bob Sample', 'fan'),
      ('${CARA}', 'Cara Sample', 'fan'), ('${NONAME}', null, 'fan');
    insert into profiles (id, display_name, role, is_banned) values ('${BANNED}', 'Banned Sample', 'fan', true);

    insert into albums (id, slug, title, album_type, release_date, status) values
      ('${ID.albumNew}', 'sample-ep-new', 'Sample EP New', 'mini_album', '2026-06-16', 'published'),
      ('${ID.albumOld}', 'sample-ep-old', 'Sample EP Old', 'mini_album', '2025-03-25', 'published'),
      ('${ID.albumDraft}', 'sample-ep-draft', 'Sample EP Draft', 'mini_album', '2026-09-01', 'draft'),
      ('${ID.albumEmpty}', 'sample-ep-empty', 'Sample EP Empty', 'mini_album', '2026-07-01', 'published');

    insert into members (id, slug, stage_name, color_hex, sort_order, status) values
      ('${ID.m1}', 'sample-member-1', 'Sample Member 1', '#FFB3D1', 1, 'published'),
      ('${ID.m2}', 'sample-member-2', 'Sample Member 2', '#B8C8FF', 2, 'published'),
      ('${ID.mDraft}', 'sample-member-draft', 'Draft Member', '#00FF00', 3, 'draft');

    insert into photocards (id, album_id, member_id, version, sort_order, status) values
      ('${ID.pc1}', '${ID.albumNew}', '${ID.m1}', 'A', 1, 'published'),
      ('${ID.pc2}', '${ID.albumNew}', '${ID.m2}', 'A', 2, 'published'),
      ('${ID.pc3}', '${ID.albumNew}', '${ID.m1}', 'B', 3, 'published'),
      ('${ID.pcDraft}', '${ID.albumNew}', '${ID.m2}', 'B', 4, 'draft'),
      ('${ID.pcDraftMember}', '${ID.albumNew}', '${ID.mDraft}', 'A', 5, 'published'),
      ('${ID.pcOld}', '${ID.albumOld}', '${ID.m1}', 'A', 1, 'published');
  `);
}

/** Owner-side writes of binder slots and trades, for arranging a test. */
export async function setSlots(
  pg: PGlite,
  user: string,
  have: string[],
  want: string[],
) {
  for (const [cards, state] of [
    [have, "have"],
    [want, "want"],
  ] as const)
    for (const c of cards)
      await pg.query(
        "insert into fan_cards (user_id, photocard_id, state) values ($1, $2, $3) on conflict (user_id, photocard_id) do update set state = excluded.state",
        [user, c, state],
      );
}

export const reset = (pg: PGlite) =>
  pg.exec(
    "delete from fan_cards; delete from trade_requests; delete from trade_match_notices; delete from fan_activity; delete from fan_room_items;",
  );
