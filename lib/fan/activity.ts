import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "../db/schema";

export type FanDb = PgDatabase<PgQueryResultHKT, typeof schema>;

export const ACTIVITY_KINDS = [
  "stream_log",
  "mission",
  "card",
  "live_attend",
  "login",
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/**
 * Records a countable fan action through `app.log_fan_activity()`, the only write path into `fan_activity`
 * (it also unlocks room items whose rule is now met). Run it inside `withUser(userId, ...)`: the function
 * reads the signed-in user from the transaction. Idempotent for login (once a day), live_attend (once a day
 * per room) and card (once per card, ever); stream_log is capped per day. Errors are SQLSTATEs
 * that `lib/fan/errors.ts` maps (28000 not signed in, 42501 banned, H2H02 stream cap).
 */
export async function logFanActivity(
  db: FanDb,
  kind: ActivityKind,
  refId: string | null = null,
  amount = 1,
): Promise<void> {
  await db.execute(
    sql`select app.log_fan_activity(${kind}, ${refId}::uuid, ${amount}::int)`,
  );
}
