import { adminDb } from "@/lib/db/client";
import { requireCronSecret } from "@/lib/cron";
import {
  countLettersDue,
  purgeOldPresence,
  WINDOW_MINUTES,
} from "@/lib/fan/capsule-cron";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily at 00:00 UTC (`0 0 * * *` in vercel.json, which WINDOW_MINUTES must match).
 *  1. Counts the letters whose open_at fell in the last day. There is no notification channel in this project yet, so
 *     nothing is sent: the route reports `notified: 0` and the count in `due`.
 *  2. The 00:00 UTC run also deletes live_presence rows older than a day.
 */
export async function GET(request: Request) {
  const denied = requireCronSecret(request);
  if (denied) return denied;

  try {
    const now = new Date();
    const db = adminDb();
    const due = await countLettersDue(db, now, WINDOW_MINUTES);
    const presencePurged =
      now.getUTCHours() === 0 ? await purgeOldPresence(db, now) : null;
    return Response.json({
      notified: 0,
      due,
      windowMinutes: WINDOW_MINUTES,
      presencePurged,
    });
  } catch (e) {
    console.error(
      "unlock-capsules failed:",
      e instanceof Error ? e.message : "unknown error",
    );
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
