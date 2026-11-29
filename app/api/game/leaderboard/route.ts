import { getSessionUserId } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { fail, logFailure, ok } from "@/lib/game/public-http";
import { getSeason, loadLeaderboard } from "@/lib/game/public-queries";

export const dynamic = "force-dynamic";

/** The top 10 of the current season, plus the caller's own rank when they are signed in. */
export async function GET() {
  try {
    const [season, userId] = await Promise.all([
      getSeason(),
      // The board is public: if the sign-in check fails, a guest's view is still right, just without "you".
      getSessionUserId().catch(() => null),
    ]);
    return ok(
      await withUser(null, (db) => loadLeaderboard(db, season, userId)),
    );
  } catch (e) {
    logFailure("game leaderboard failed:", e);
    return fail(
      503,
      "unavailable",
      "The leaderboard is not available right now",
    );
  }
}
