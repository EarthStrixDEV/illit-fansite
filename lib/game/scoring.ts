import {
  MAX_ROUND_MINUTES,
  MIN_SECONDS_PER_QUESTION,
  POINTS_PER_CORRECT,
  type QuizPayload,
} from "./types";

export type Verdict = {
  correct: boolean;
  correctIndex: number;
  explanation: string | null;
};

/** Grades one choice. A choice outside the list (or none) is wrong. */
export function gradeAnswer(item: QuizPayload, choice: unknown): Verdict {
  return {
    correct:
      Number.isInteger(choice) && (choice as number) === item.answerIndex,
    correctIndex: item.answerIndex,
    explanation: item.explanation ?? null,
  };
}

export type RoundScore = { correct: number; total: number; score: number };

/**
 * The score of a finished round, computed from the stored answers and the player's choices, one per
 * question in the token's order. The browser never reports a score, only its choices.
 */
export function scoreRound(
  items: readonly QuizPayload[],
  choices: readonly unknown[],
): RoundScore {
  const correct = items.filter(
    (item, i) => gradeAnswer(item, choices[i]).correct,
  ).length;
  return {
    correct,
    total: items.length,
    score: correct * POINTS_PER_CORRECT,
  };
}

export type Timing =
  { ok: true } | { ok: false; reason: "too_fast" | "too_slow" };

/** A round cannot be finished faster than reading each question allows, or kept open indefinitely. */
export function checkTiming(
  issuedAt: number,
  now: number,
  questions: number,
): Timing {
  const elapsed = now - issuedAt;
  if (elapsed < questions * MIN_SECONDS_PER_QUESTION * 1000)
    return { ok: false, reason: "too_fast" };
  if (elapsed > MAX_ROUND_MINUTES * 60_000)
    return { ok: false, reason: "too_slow" };
  return { ok: true };
}
