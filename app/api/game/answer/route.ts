import { z } from "zod";
import { withUser } from "@/lib/db/client";
import { fail, logFailure, ok, readJson } from "@/lib/game/public-http";
import { loadQuizzesById } from "@/lib/game/public-queries";
import type { AnswerResult } from "@/lib/game/public-types";
import { gradeAnswer } from "@/lib/game/scoring";
import { verifyRound } from "@/lib/game/token";

export const dynamic = "force-dynamic";

const body = z.object({
  token: z.string().min(1).max(4000),
  index: z.number().int().min(0).max(49),
  choice: z.number().int().nullable(),
});

/**
 * Grades one answer of a round and reveals the right one with its explanation and source. Stateless: it writes
 * nothing, and the score is computed again from the choices when the round is submitted.
 */
export async function POST(request: Request) {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return fail(400, "bad_request", "Invalid request");
  const { token, index, choice } = parsed.data;

  try {
    const verified = verifyRound(token);
    if (!verified.ok)
      return fail(
        401,
        verified.reason === "expired" ? "expired" : "bad_token",
        "This round is not valid any more",
      );
    const id = verified.claims.items[index];
    if (!id) return fail(400, "bad_request", "No such question");

    const quiz = (await withUser(null, (db) => loadQuizzesById(db, [id]))).get(
      id,
    );
    if (!quiz) return fail(404, "question_gone", "This question was withdrawn");

    const verdict = gradeAnswer(quiz.quiz, choice);
    return ok({
      correct: verdict.correct,
      correctIndex: verdict.correctIndex,
      explanation: verdict.explanation,
      sourceUrl: quiz.quiz.sourceUrl ?? null,
    } satisfies AnswerResult);
  } catch (e) {
    logFailure("game answer failed:", e);
    return fail(503, "unavailable", "The game is not available right now");
  }
}
