import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { fail, logFailure, ok, readJson } from "@/lib/game/public-http";
import {
  bestScore,
  getSeason,
  insertScore,
  isUniqueViolation,
  loadQuizzesById,
} from "@/lib/game/public-queries";
import type { ScoreResult } from "@/lib/game/public-types";
import { checkTiming, scoreRound } from "@/lib/game/scoring";
import { verifyRound } from "@/lib/game/token";
import { enforce, RULES } from "@/lib/rate-limit";
import { hasRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

// The browser sends its choices, never a score. A missing or null choice is a wrong answer.
const body = z.object({
  token: z.string().min(1).max(4000),
  choices: z.array(z.number().int().nullable()).max(50),
});

/**
 * Saves a finished round for the signed-in player. Everything that counts is checked here: who the round was
 * issued to, that it is this season, that it took a believable time, and the score itself, which is recomputed
 * from the stored answers. The round id is unique, so a round saves once.
 */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail(401, "login_required", "Sign in to save your score");
    if (!hasRole(user, "fan"))
      return fail(403, "forbidden", "This account cannot save scores");
    const limited = await enforce(request, user.id, RULES.gameScore);
    if (limited) return limited;

    const parsed = body.safeParse(await readJson(request));
    if (!parsed.success) return fail(400, "bad_request", "Invalid request");
    const { token, choices } = parsed.data;

    const verified = verifyRound(token);
    if (!verified.ok)
      return fail(
        401,
        verified.reason === "expired" ? "expired" : "bad_token",
        "This round is not valid any more",
      );
    const { claims } = verified;
    if (claims.uid !== user.id)
      return fail(403, "wrong_player", "This round belongs to someone else");

    if (claims.season !== (await getSeason()))
      return fail(409, "season_changed", "A new season has started");

    const timing = checkTiming(claims.iat, Date.now(), claims.items.length);
    if (!timing.ok)
      return fail(
        422,
        timing.reason,
        timing.reason === "too_fast"
          ? "That round was too quick to count"
          : "That round took too long to count",
      );

    const stored = await withUser(null, (db) =>
      loadQuizzesById(db, claims.items),
    );
    // A question withdrawn mid-round is left out; the choices stay lined up with the questions that remain.
    const present = claims.items.flatMap((id, i) => {
      const row = stored.get(id);
      return row ? [{ quiz: row.quiz, choice: choices[i] ?? null }] : [];
    });
    if (present.length === 0)
      return fail(409, "round_changed", "This round's questions are gone");

    const result = scoreRound(
      present.map((p) => p.quiz),
      present.map((p) => p.choice),
    );

    try {
      await insertScore({
        userId: user.id,
        season: claims.season,
        score: result.score,
        roundId: claims.rid,
      });
    } catch (e) {
      if (isUniqueViolation(e))
        return fail(409, "already_submitted", "This round is already saved");
      throw e;
    }

    const best = await withUser(user.id, (db) =>
      bestScore(db, user.id, claims.season),
    );
    return ok({
      score: result.score,
      correct: result.correct,
      total: result.total,
      best,
    } satisfies ScoreResult);
  } catch (e) {
    logFailure("game score failed:", e);
    return fail(503, "unavailable", "The game is not available right now");
  }
}
