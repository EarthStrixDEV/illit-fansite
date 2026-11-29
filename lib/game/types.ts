import { z } from "zod";

/** The only game kind so far: a multiple-choice question stored in `game_items` with kind 'quiz'. */
export const QUIZ_KIND = "quiz";

/** Questions per round, and the fewest active questions that make a round worth playing. */
export const ROUND_SIZE = 10;
export const MIN_QUESTIONS = 3;

export const POINTS_PER_CORRECT = 100;

/** Time bounds for a submitted round, measured on the server from the token's issue time. */
export const MIN_SECONDS_PER_QUESTION = 1.5;
export const MAX_ROUND_MINUTES = 30;

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  }, "Use an http(s) URL");

/** `game_items.payload` of a quiz question. The source backs the fact the question rests on. */
export const QuizPayloadSchema = z
  .object({
    question: z.string().trim().min(1, "Write the question").max(200),
    choices: z
      .array(z.string().trim().min(1, "A choice cannot be empty").max(80))
      .min(2, "Give at least two choices")
      .max(4, "At most four choices"),
    answerIndex: z.number().int().min(0),
    explanation: z.string().trim().max(300).optional(),
    sourceUrl: httpUrl.optional(),
  })
  .refine((q) => q.answerIndex < q.choices.length, {
    message: "The right answer must be one of the choices",
    path: ["answerIndex"],
  })
  .refine(
    (q) =>
      new Set(q.choices.map((c) => c.toLowerCase())).size === q.choices.length,
    { message: "Choices must be different from each other", path: ["choices"] },
  );
export type QuizPayload = z.infer<typeof QuizPayloadSchema>;

/** The stored payload when it is a valid quiz, else null. A bad row is skipped, never served. */
export function parseQuiz(payload: unknown): QuizPayload | null {
  const parsed = QuizPayloadSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

/** What the player's browser gets for a question: no right answer, no explanation. */
export type PublicQuestion = {
  id: string;
  question: string;
  choices: string[];
};

export type LeaderboardRow = {
  rank: number;
  name: string;
  score: number;
};
