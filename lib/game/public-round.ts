import {
  MIN_QUESTIONS,
  parseQuiz,
  ROUND_SIZE,
  type PublicQuestion,
  type QuizPayload,
} from "./types";

/** A stored question that passed `parseQuiz`. */
export type QuizRow = { id: string; quiz: QuizPayload };

/** Rows whose payload is not a valid quiz are dropped: a bad row is never served. */
export function parseQuizRows(
  rows: readonly { id: string; payload: unknown }[],
): QuizRow[] {
  const out: QuizRow[] = [];
  for (const row of rows) {
    const quiz = parseQuiz(row.payload);
    if (quiz) out.push({ id: row.id, quiz });
  }
  return out;
}

/** Fisher-Yates on a copy. `random` returns [0, 1). */
export function shuffle<T>(
  items: readonly T[],
  random: () => number = Math.random,
): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Up to ROUND_SIZE questions in random order, or null when there are fewer than MIN_QUESTIONS.
 * The choices keep the order the editor wrote: the stored answer index points into it.
 */
export function pickRound(
  rows: readonly QuizRow[],
  random: () => number = Math.random,
): QuizRow[] | null {
  if (rows.length < MIN_QUESTIONS) return null;
  return shuffle(rows, random).slice(0, ROUND_SIZE);
}

/** The browser's copy of a question: no right answer, no explanation, no source. */
export function toPublicQuestion(row: QuizRow): PublicQuestion {
  return {
    id: row.id,
    question: row.quiz.question,
    choices: [...row.quiz.choices],
  };
}
