import { and, eq, inArray, sql } from "drizzle-orm";
import { adminDb, type Db } from "../db/client";
import { gameItems, gameScores, siteSettings } from "../db/schema";
import { parseSetting } from "../settings/schema";
import { parseQuizRows, type QuizRow } from "./public-round";
import type { LeaderboardResponse } from "./public-types";
import { QUIZ_KIND, type LeaderboardRow } from "./types";

export const LEADERBOARD_SIZE = 10;
export const FALLBACK_NAME = "A GLLIT fan";

/**
 * The current season. `game_season` is not a public-readable setting key, so this one-row read uses the owner
 * client. It returns nothing but the season string.
 */
export async function getSeason(): Promise<string> {
  const [row] = await adminDb()
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.key, "game_season"));
  return parseSetting("game_season", row?.value);
}

/** Every active, valid quiz question. Run it as a guest: RLS already hides inactive rows. */
export async function loadActiveQuizzes(db: Db): Promise<QuizRow[]> {
  const rows = await db
    .select({ id: gameItems.id, payload: gameItems.payload })
    .from(gameItems)
    .where(eq(gameItems.kind, QUIZ_KIND))
    .orderBy(gameItems.sortOrder, gameItems.id);
  return parseQuizRows(rows);
}

/** The questions with these ids that are still active and valid, by id. */
export async function loadQuizzesById(
  db: Db,
  ids: readonly string[],
): Promise<Map<string, QuizRow>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: gameItems.id, payload: gameItems.payload })
    .from(gameItems)
    .where(and(eq(gameItems.kind, QUIZ_KIND), inArray(gameItems.id, [...ids])));
  return new Map(parseQuizRows(rows).map((r) => [r.id, r]));
}

/**
 * Stores a finished round. This is the one insert the app role cannot do (game_scores has no insert grant, so
 * a browser can never write a score); the score route calls it after it has recomputed the score itself.
 */
export async function insertScore(row: {
  userId: string;
  season: string;
  score: number;
  roundId: string;
}): Promise<void> {
  await adminDb().insert(gameScores).values(row);
}

/** True for a Postgres unique violation (SQLSTATE 23505), also when the driver wraps it in another error. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e && depth < 4; depth++) {
    if (typeof e === "object" && (e as { code?: unknown }).code === "23505")
      return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

/** The user's best score in a season (0 when none). */
export async function bestScore(
  db: Db,
  userId: string,
  season: string,
): Promise<number> {
  const [row] = await db
    .select({ best: sql<number>`coalesce(max(${gameScores.score}), 0)::int` })
    .from(gameScores)
    .where(and(eq(gameScores.userId, userId), eq(gameScores.season, season)));
  return row?.best ?? 0;
}

type BoardRow = {
  user_id: string;
  score: number;
  display_name: string | null;
  rank: number;
};

/** A name from a profile, trimmed and capped; a missing one becomes the fallback. */
export function boardName(displayName: string | null): string {
  return displayName?.trim().slice(0, 40) || FALLBACK_NAME;
}

/**
 * The top 10 of a season, one row per player (their best score; a tie goes to whoever reached it first), and the
 * caller's own rank. Banned players are not in `public_profiles`, so they are not on the board. Run it as a guest.
 */
export async function loadLeaderboard(
  db: Db,
  season: string,
  userId: string | null,
): Promise<LeaderboardResponse> {
  const { rows } = await db.execute<BoardRow>(sql`
    with per_user as (
      select distinct on (s.user_id) s.user_id, s.score, s.played_at, p.display_name
      from game_scores s
      join public_profiles p on p.id = s.user_id
      where s.season = ${season}
      order by s.user_id, s.score desc, s.played_at asc
    ), ranked as (
      select user_id, score, display_name,
             (row_number() over (order by score desc, played_at asc, user_id))::int as rank
      from per_user
    )
    select user_id, score, display_name, rank
    from ranked
    where rank <= ${LEADERBOARD_SIZE} or user_id = ${userId}::text
    order by rank
  `);

  const top: LeaderboardRow[] = rows
    .filter((r) => r.rank <= LEADERBOARD_SIZE)
    .map((r) => ({
      rank: r.rank,
      name: boardName(r.display_name),
      score: r.score,
    }));
  const mine = userId ? rows.find((r) => r.user_id === userId) : undefined;
  return {
    season,
    rows: top,
    you: mine ? { rank: mine.rank, best: mine.score } : null,
  };
}
