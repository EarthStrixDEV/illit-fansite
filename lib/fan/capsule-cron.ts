// Owner-client queries for the unlock-capsules cron (they bypass RLS: only /api/cron/unlock-capsules may use them).
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";

/**
 * Must match the schedule in vercel.json (`0 0 * * *`, daily, the most a Hobby plan allows): each run looks back exactly
 * one run, so a letter whose open_at is 00:00 KST (15:00 UTC) is found by exactly one run.
 */
export const WINDOW_MINUTES = 1440;

/** Letters whose open_at fell in (now - window, now]: the ones that just opened. */
export async function countLettersDue(
  db: Db,
  now: Date,
  windowMinutes = WINDOW_MINUTES,
): Promise<number> {
  const res = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from capsule_letters
     where open_at <= ${now.toISOString()}::timestamptz
       and open_at > ${now.toISOString()}::timestamptz - make_interval(mins => ${windowMinutes}::int)
  `);
  return Number(res.rows[0]?.n ?? 0);
}

/**
 * Presence rows are heartbeats of the live waiting room: anything older than a day is dead weight.
 * Returns the number of rows removed.
 */
export async function purgeOldPresence(db: Db, now: Date): Promise<number> {
  const res = await db.execute<{ n: number }>(sql`
    with gone as (
      delete from live_presence
       where seen_at < ${now.toISOString()}::timestamptz - interval '1 day' returning 1
    ) select count(*)::int as n from gone
  `);
  return Number(res.rows[0]?.n ?? 0);
}
