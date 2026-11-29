import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { fail, logFailure, ok } from "@/lib/game/public-http";
import { getSeason, loadActiveQuizzes } from "@/lib/game/public-queries";
import { pickRound, toPublicQuestion } from "@/lib/game/public-round";
import type { RoundResponse } from "@/lib/game/public-types";
import { signRound } from "@/lib/game/token";
import { enforce, RULES } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Starts a round: up to 10 random active questions and a signed token that remembers which questions, in which
 * order, for whom (the signed-in user or a guest) and when. The answers stay on the server.
 */
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser(); // cached for the rest of the request
    const limited = await enforce(request, user?.id ?? null, RULES.gameRound);
    if (limited) return limited;
    const [quizzes, season] = await Promise.all([
      withUser(null, loadActiveQuizzes),
      getSeason(),
    ]);
    const picked = pickRound(quizzes);
    if (!picked) return ok({ status: "not_enough" } satisfies RoundResponse);

    const token = signRound({
      rid: randomUUID(),
      uid: user?.id ?? null,
      season,
      items: picked.map((p) => p.id),
      iat: Date.now(),
    });
    return ok({
      status: "ok",
      token,
      season,
      signedIn: user !== null,
      questions: picked.map(toPublicQuestion),
    } satisfies RoundResponse);
  } catch (e) {
    logFailure("game round failed:", e);
    return fail(503, "unavailable", "The game is not available right now");
  }
}
