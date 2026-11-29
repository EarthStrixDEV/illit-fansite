import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { as, createMigratedDb } from "../db/helpers";

/** The year every fixture lives in (Thai calendar year). */
export const YEAR = 2027;

export const A = "wr-fan-a";
export const B = "wr-fan-b";
export const C = "wr-fan-c";
/** Banned: has the most activity and must still be left out of the ranking and the snapshots. */
export const X = "wr-fan-banned";
export const ALL = [A, B, C, X];

export const ID = {
  album: "a1000000-0000-4000-8000-000000000001",
  member: "b1000000-0000-4000-8000-000000000001",
  draftMember: "b1000000-0000-4000-8000-000000000002",
  pc1: "c1000000-0000-4000-8000-000000000001",
  pc2: "c1000000-0000-4000-8000-000000000002",
  pcDraft: "c1000000-0000-4000-8000-000000000003",
};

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

/** Writes one fan_activity row at a fixed instant (the owner may; fans only go through app.log_fan_activity). */
export const act = (
  pg: PGlite,
  user: string,
  kind: string,
  at: string,
  amount = 1,
) =>
  pg.query(
    "insert into fan_activity (user_id, kind, amount, created_at) values ($1, $2, $3, $4)",
    [user, kind, amount, at],
  );

/**
 * Fixtures, all obviously fake. Thai-year edges for A: 2026-12-31 17:30Z is Jan 1 00:30 in Bangkok (inside 2027) and
 * 2027-12-31 17:30Z is Jan 1 2028 (outside).
 *   A: logins on 3 days (one at the year edge), 1 live room, 1 card, plus stream_log and mission rows that must not count.
 *      score 5, active days 4 (Jan 1, Mar 1, Mar 2, Jun 1), have 1 published card, wants another, bias = the member.
 *   B: 2 login days, no fan profile (nickname falls back to the account name).  C: 1 login.
 *   X: banned, 5 logins.
 */
export async function createFixtureDb(): Promise<PGlite> {
  const pg = await createMigratedDb();
  await pg.exec(`
    insert into profiles (id, display_name, role, is_banned) values
      ('${A}', 'Account A', 'fan', false), ('${B}', 'Account B', 'fan', false),
      ('${C}', 'Account C', 'fan', false), ('${X}', 'Account X', 'fan', true);
    insert into albums (id, slug, title, album_type, status) values ('${ID.album}', 'wr-test-ep', 'Test EP', 'mini_album', 'published');
    insert into members (id, slug, stage_name, color_hex, status) values
      ('${ID.member}', 'wr-test-member', 'Test Member', '#FF0066', 'published'),
      ('${ID.draftMember}', 'wr-draft-member', 'Draft Member', '#00FF66', 'draft');
    insert into photocards (id, album_id, member_id, version, status) values
      ('${ID.pc1}', '${ID.album}', '${ID.member}', 'A', 'published'),
      ('${ID.pc2}', '${ID.album}', '${ID.member}', 'B', 'published'),
      ('${ID.pcDraft}', '${ID.album}', '${ID.member}', 'C', 'draft');
    insert into fan_profiles (user_id, nickname, bias_member_id) values ('${A}', 'Fan A Nick', '${ID.member}');
    insert into fan_cards (user_id, photocard_id, state) values
      ('${A}', '${ID.pc1}', 'have'), ('${A}', '${ID.pc2}', 'want'), ('${A}', '${ID.pcDraft}', 'have');
  `);
  await act(pg, A, "login", "2026-12-31T17:30:00Z");
  await act(pg, A, "login", "2027-03-01T10:00:00Z");
  await act(pg, A, "live_attend", "2027-03-01T12:00:00Z"); // same Thai day as the login above
  await act(pg, A, "login", "2027-03-02T10:00:00Z");
  await act(pg, A, "card", "2027-06-01T10:00:00Z");
  await act(pg, A, "stream_log", "2027-05-01T10:00:00Z", 120); // never counted
  await act(pg, A, "mission", "2027-05-02T10:00:00Z"); // never counted
  await act(pg, A, "login", "2027-12-31T17:30:00Z"); // next Thai year
  await act(pg, B, "login", "2027-03-01T10:00:00Z");
  await act(pg, B, "login", "2027-03-05T10:00:00Z");
  await act(pg, C, "login", "2027-03-01T10:00:00Z");
  for (let d = 1; d <= 5; d++)
    await act(pg, X, "login", `2027-04-0${d}T10:00:00Z`);
  return pg;
}
