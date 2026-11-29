import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db/client";
import { as } from "../db/helpers";

export const SECRET = "test-secret-at-least-32-characters-long";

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
export const BANNED = "u-banned";

/** `q(1)` .. `q(12)`: valid questions. `INACTIVE` and `BROKEN` must never be served. */
export const q = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const INACTIVE = q(90);
export const BROKEN = q(91);

/** Obviously generic sample data. The right answer is always index 1 ("B"), so a test can say what it expects. */
export const payload = (n: number, over: Record<string, unknown> = {}) => ({
  question: `Sample question ${n}?`,
  choices: ["A", "B", "C"],
  answerIndex: 1,
  explanation: `Sample explanation ${n}.`,
  sourceUrl: `https://example.test/source/${n}`,
  ...over,
});

/** Three profiles (one without a name) and one banned profile. */
export async function seedProfiles(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ALICE}', 'Alice Sample', 'fan'), ('${BOB}', 'Bob Sample', 'fan'),
      ('${CARA}', null, 'fan');
    insert into profiles (id, display_name, role, is_banned) values ('${BANNED}', 'Banned Sample', 'fan', true);
  `);
}

/** Twelve active questions, one inactive one and one whose payload is not a quiz. */
export async function seedItems(pg: PGlite) {
  await pg.exec("delete from game_items");
  for (let n = 1; n <= 12; n++) {
    await pg.query(
      "insert into game_items (id, kind, payload, sort_order) values ($1, 'quiz', $2, $3)",
      [q(n), JSON.stringify(payload(n)), n],
    );
  }
  await pg.query(
    "insert into game_items (id, kind, payload, is_active) values ($1, 'quiz', $2, false)",
    [INACTIVE, JSON.stringify(payload(90))],
  );
  await pg.query(
    "insert into game_items (id, kind, payload) values ($1, 'quiz', $2)",
    [BROKEN, JSON.stringify({ question: "No choices here" })],
  );
}

export async function setSeason(pg: PGlite, season: string | null) {
  await pg.exec("delete from site_settings where key = 'game_season'");
  if (season !== null)
    await pg.query(
      "insert into site_settings (key, value) values ('game_season', $1)",
      [JSON.stringify(season)],
    );
}

/** A score row written by the owner, for leaderboard tests. */
export async function addScore(
  pg: PGlite,
  row: { user: string; score: number; at: string; season?: string },
) {
  await pg.query(
    "insert into game_scores (user_id, season, score, played_at) values ($1, $2, $3, $4)",
    [row.user, row.season ?? "S1", row.score, row.at],
  );
}
