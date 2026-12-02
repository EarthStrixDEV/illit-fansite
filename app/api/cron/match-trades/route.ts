import { requireCronSecret } from "@/lib/cron";
import { adminDb } from "@/lib/db/client";
import { recordNewTradeMatches } from "@/lib/fan/binder-cron";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/match-trades: Vercel Cron, daily at 01:00 UTC (vercel.json).
 * Finds new photocard trade matches (`app.trade_pairs`, owner-only) and records each one in `trade_match_notices`
 * (insert on conflict do nothing, so a match is recorded once). There is no notification channel yet, so `notified`
 * is always 0: `recorded` counts the new rows a channel would send for. Idempotent: a second run records nothing.
 */
export async function GET(request: Request) {
  const denied = requireCronSecret(request);
  if (denied) return denied;

  const { recorded } = await recordNewTradeMatches(adminDb());
  return Response.json({ notified: 0, recorded });
}
