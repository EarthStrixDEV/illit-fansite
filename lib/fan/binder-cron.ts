import { sql } from "drizzle-orm";
import type { FanDb } from "./activity";

export interface MatchRecordSummary {
  /** New rows written to trade_match_notices (one per user and swap, so a two-way match is two rows). */
  recorded: number;
  /** Distinct users who now have at least one new match. */
  users: number;
  recipients: string[];
}

/**
 * Cron only (pass `adminDb()`: the owner bypasses RLS and may call `app.trade_pairs`). Records every match that has no
 * row in `trade_match_notices` yet and returns what is new. `onlyUsers` limits it to those recipients (tests).
 * There is no notification channel in this project: this is the bookkeeping half. A channel would send to the returned
 * recipients; the row is the "already told" marker, so nothing else needs to change then.
 */
export async function recordNewTradeMatches(
  db: FanDb,
  onlyUsers: readonly string[] | null = null,
): Promise<MatchRecordSummary> {
  // An array would be spread into a parameter list by the sql tag, so the recipients travel as one JSON value.
  const filter = onlyUsers
    ? sql`where p.user_id in (select jsonb_array_elements_text(${JSON.stringify(onlyUsers)}::jsonb))`
    : sql``;
  const res = await db.execute(sql`
    insert into trade_match_notices (user_id, partner_id, give_card_id, get_card_id)
    select p.user_id, p.partner_id, p.give_card_id, p.get_card_id
      from app.trade_pairs(null, null) p
      ${filter}
    on conflict do nothing
    returning user_id
  `);
  const rows: { user_id: string }[] = Array.isArray(res)
    ? res
    : ((res as { rows?: { user_id: string }[] }).rows ?? []);
  const recipients = [...new Set(rows.map((r) => r.user_id))];
  return { recorded: rows.length, users: recipients.length, recipients };
}
