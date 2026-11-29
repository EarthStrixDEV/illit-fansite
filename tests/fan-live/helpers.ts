import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user, null = guest. */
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
export const CARA = "u-cara"; // no display name
export const BANNED = "u-banned";

/** Fixed ids so the tests can say what they expect. */
const id = (block: number, n: number) =>
  `00000000-0000-4000-${String(block).padStart(4, "0")}-${String(n).padStart(12, "0")}`;
export const CD = {
  main: id(1, 1), // target in 1 hour, room open
  draft: id(1, 2), // not published
  noRoom: id(1, 3), // published, no live_rooms row
  closed: id(1, 4), // room closed an hour ago
  before: id(1, 5), // room opens in an hour
  past: id(1, 6), // target one minute ago, room open
};
export const ROOM = {
  main: id(2, 1),
  closed: id(2, 4),
  before: id(2, 5),
  past: id(2, 6),
};
export const UNKNOWN = id(9, 9);

export async function seedProfiles(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ALICE}', 'Alice Sample', 'fan'), ('${BOB}', 'Bob Sample', 'fan'), ('${CARA}', null, 'fan');
    insert into profiles (id, display_name, role, is_banned) values ('${BANNED}', 'Banned Sample', 'fan', true);
  `);
}

/** Six countdowns and four rooms (slow mode 60 s), all built from the database clock so the windows are exact. */
export async function seedWorld(pg: PGlite) {
  const countdown = (cid: string, status: string, target: string) =>
    pg.query(
      `insert into countdowns (id, title, kind, target_at, status) values ($1, 'Sample comeback', 'comeback', ${target}, $2)`,
      [cid, status],
    );
  await countdown(CD.main, "published", "now() + interval '1 hour'");
  await countdown(CD.draft, "draft", "now() + interval '1 hour'");
  await countdown(CD.noRoom, "published", "now() + interval '1 hour'");
  await countdown(CD.closed, "published", "now() + interval '1 hour'");
  await countdown(CD.before, "published", "now() + interval '1 hour'");
  await countdown(CD.past, "published", "now() - interval '1 minute'");
  const room = (rid: string, cid: string, opens: string, closes: string) =>
    pg.query(
      `insert into live_rooms (id, countdown_id, opens_at, closes_at, slow_mode_sec) values ($1, $2, ${opens}, ${closes}, 60)`,
      [rid, cid],
    );
  await room(
    ROOM.main,
    CD.main,
    "now() - interval '1 hour'",
    "now() + interval '2 hours'",
  );
  await room(
    ROOM.closed,
    CD.closed,
    "now() - interval '3 hours'",
    "now() - interval '1 hour'",
  );
  await room(
    ROOM.before,
    CD.before,
    "now() + interval '1 hour'",
    "now() + interval '3 hours'",
  );
  await room(
    ROOM.past,
    CD.past,
    "now() - interval '1 hour'",
    "now() + interval '2 hours'",
  );
}

/** Clears everything a test can write, keeping the fixtures. */
export async function resetLive(pg: PGlite) {
  await pg.exec(`
    delete from live_messages; delete from live_presence; delete from fan_activity; delete from fan_room_items;
    update live_rooms set cheers = 0;
    update profiles set is_banned = (id = '${BANNED}');
  `);
}
