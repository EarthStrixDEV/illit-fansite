import type {
  AnswerResult,
  ApiResult,
  GameApi,
  LeaderboardResponse,
} from "@/lib/game/public-types";
import { POINTS_PER_CORRECT, type QuizPayload } from "@/lib/game/types";

/** Generic sample questions (colors, counting, fruit): none says anything about the real group. */
const SAMPLE_QUIZ: QuizPayload[] = [
  {
    question: "What color do you get by mixing blue and yellow paint?",
    choices: ["Green", "Purple", "Orange"],
    answerIndex: 0,
    explanation: "Blue and yellow paint mix to green.",
  },
  {
    question: "How many sides does a triangle have?",
    choices: ["Three", "Four", "Five"],
    answerIndex: 0,
  },
  {
    question: "Which of these is a fruit?",
    choices: ["Carrot", "Apple", "Potato", "Onion"],
    answerIndex: 1,
    explanation: "An apple is a fruit; the others are vegetables.",
    sourceUrl: "https://example.com/sample-source",
  },
  {
    question: "What is 6 + 7?",
    choices: ["12", "13", "14"],
    answerIndex: 1,
    explanation: "Six plus seven is thirteen.",
  },
  {
    question: "How many days are there in one week?",
    choices: [
      "Seven, counting from Monday through to Sunday at the end",
      "Five",
      "Ten",
    ],
    answerIndex: 0,
    explanation: "A week has seven days.",
  },
];

export type PreviewOptions = {
  guest: boolean;
  /** The round route says there are not enough questions. */
  empty: boolean;
  /** The round route fails. */
  failRound: boolean;
  /** The first save fails with a network error; the retry works. */
  failSave: boolean;
  board: "full" | "empty" | "error";
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });

const sampleBoard = (guest: boolean): LeaderboardResponse => ({
  season: "SAMPLE",
  rows: Array.from({ length: 10 }, (_, i) => ({
    rank: i + 1,
    name: i === 3 ? "A GLLIT fan" : `Sample Player ${i + 1}`,
    score: 1000 - i * 80,
  })),
  you: guest ? null : { rank: 14, best: 200 },
});

/**
 * A stand-in for the /api/game routes with the sample questions above, answering after a short pause like the network
 * would. The right answers live here in the browser, which is fine for a preview and is exactly what the real
 * round route never allows.
 */
export function sampleApi(options: PreviewOptions): GameApi {
  let saveAttempts = 0;
  return {
    async round() {
      await wait(350);
      if (options.failRound)
        return { ok: false, status: 503, code: "unavailable" };
      if (options.empty) return ok({ status: "not_enough" });
      return ok({
        status: "ok",
        token: "sample-round",
        season: "SAMPLE",
        signedIn: !options.guest,
        questions: SAMPLE_QUIZ.map((quiz, i) => ({
          id: `sample-${i}`,
          question: quiz.question,
          choices: quiz.choices,
        })),
      });
    },
    async answer(_token, index, choice) {
      await wait(250);
      const quiz = SAMPLE_QUIZ[index];
      const result: AnswerResult = {
        correct: choice === quiz.answerIndex,
        correctIndex: quiz.answerIndex,
        explanation: quiz.explanation ?? null,
        sourceUrl: quiz.sourceUrl ?? null,
      };
      return ok(result);
    },
    async score(_token, choices) {
      await wait(400);
      if (options.failSave && saveAttempts++ === 0)
        return { ok: false, status: 0, code: "network" };
      const correct = SAMPLE_QUIZ.filter(
        (quiz, i) => choices[i] === quiz.answerIndex,
      ).length;
      const score = correct * POINTS_PER_CORRECT;
      return ok({
        score,
        correct,
        total: SAMPLE_QUIZ.length,
        best: Math.max(score, 300),
      });
    },
    async leaderboard() {
      await wait(500);
      if (options.board === "error")
        return { ok: false, status: 503, code: "unavailable" };
      if (options.board === "empty")
        return ok({ season: "SAMPLE", rows: [], you: null });
      return ok(sampleBoard(options.guest));
    },
  };
}
