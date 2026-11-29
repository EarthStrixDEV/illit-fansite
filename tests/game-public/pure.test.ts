import { describe, expect, it } from "vitest";
import { boardName, isUniqueViolation } from "@/lib/game/public-queries";
import {
  parseQuizRows,
  pickRound,
  shuffle,
  toPublicQuestion,
  type QuizRow,
} from "@/lib/game/public-round";
import {
  CONFETTI_COUNT,
  celebrates,
  choiceState,
  confettiPiece,
  errorMessage,
  isRetryable,
  localScore,
  progressPercent,
  resultTitle,
  safeHttpUrl,
  scoreLabel,
  signInHref,
  verdictAnnouncement,
} from "@/lib/game/public-view";
import { MIN_QUESTIONS, ROUND_SIZE } from "@/lib/game/types";
import { payload, q } from "./helpers";

const rows = (n: number): QuizRow[] =>
  Array.from({ length: n }, (_, i) => ({
    id: q(i + 1),
    quiz: payload(i + 1) as QuizRow["quiz"],
  }));

/** A repeatable stand-in for Math.random. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe("round building", () => {
  it("drops rows whose payload is not a valid quiz", () => {
    const parsed = parseQuizRows([
      { id: q(1), payload: payload(1) },
      { id: q(2), payload: { question: "No choices" } },
      { id: q(3), payload: payload(3, { answerIndex: 9 }) },
      { id: q(4), payload: "text" },
    ]);
    expect(parsed.map((r) => r.id)).toEqual([q(1)]);
  });

  it("shuffles a copy and keeps every item", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffle(input, seeded(7));
    expect(out).not.toBe(input);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(out).not.toEqual(input);
  });

  it("picks at most ROUND_SIZE questions, each once", () => {
    const picked = pickRound(rows(25), seeded(3));
    expect(picked).toHaveLength(ROUND_SIZE);
    expect(new Set(picked?.map((r) => r.id)).size).toBe(ROUND_SIZE);
  });

  it("uses every question when there are fewer than a full round", () => {
    expect(pickRound(rows(MIN_QUESTIONS))).toHaveLength(MIN_QUESTIONS);
    expect(pickRound(rows(6))).toHaveLength(6);
  });

  it("gives nothing below the minimum", () => {
    expect(pickRound(rows(MIN_QUESTIONS - 1))).toBeNull();
    expect(pickRound([])).toBeNull();
  });

  it("does not reorder the choices", () => {
    const picked = pickRound(rows(12), seeded(11)) ?? [];
    for (const p of picked) expect(p.quiz.choices).toEqual(["A", "B", "C"]);
  });

  it("sends the browser only the id, question and choices", () => {
    expect(toPublicQuestion(rows(1)[0])).toEqual({
      id: q(1),
      question: "Sample question 1?",
      choices: ["A", "B", "C"],
    });
  });
});

describe("leaderboard names", () => {
  it("falls back for a missing or blank name and caps a long one", () => {
    expect(boardName(null)).toBe("A GLLIT fan");
    expect(boardName("   ")).toBe("A GLLIT fan");
    expect(boardName("  Alice  ")).toBe("Alice");
    expect(boardName("x".repeat(100))).toHaveLength(40);
  });
});

describe("isUniqueViolation", () => {
  it("sees SQLSTATE 23505 directly or under a wrapper", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(
      isUniqueViolation(new Error("wrapped", { cause: { code: "23505" } })),
    ).toBe(true);
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isUniqueViolation(new Error("plain"))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation("23505")).toBe(false);
  });
});

describe("view helpers", () => {
  it("celebrates from half right", () => {
    expect(celebrates(5, 10)).toBe(true);
    expect(celebrates(4, 10)).toBe(false);
    expect(celebrates(2, 3)).toBe(true);
    expect(celebrates(1, 3)).toBe(false);
    expect(celebrates(0, 0)).toBe(false);
  });

  it("titles a round", () => {
    expect(resultTitle(10, 10)).toBe("Perfect round!");
    expect(resultTitle(6, 10)).toBe("Nice round!");
    expect(resultTitle(2, 10)).toBe("Good try!");
  });

  it("scores like the server and formats it", () => {
    expect(localScore(7)).toBe(700);
    expect(scoreLabel(1000)).toBe("1,000");
  });

  it("moves the progress bar once a question is answered", () => {
    expect(progressPercent(0, 10, false)).toBe(0);
    expect(progressPercent(0, 10, true)).toBe(10);
    expect(progressPercent(9, 10, true)).toBe(100);
    expect(progressPercent(3, 0, true)).toBe(0);
  });

  it("shows the right answer and the player's wrong pick", () => {
    const verdict = { correctIndex: 1 };
    expect(choiceState(0, null, null)).toBe("idle");
    expect(choiceState(0, 0, null)).toBe("idle");
    expect(choiceState(1, 0, verdict)).toBe("correct");
    expect(choiceState(0, 0, verdict)).toBe("wrong");
    expect(choiceState(2, 0, verdict)).toBe("idle");
    expect(choiceState(1, 1, verdict)).toBe("correct");
  });

  it("announces the verdict, with the explanation when there is one", () => {
    const base = { correctIndex: 1, sourceUrl: null };
    const choices = ["A", "B", "C"];
    expect(
      verdictAnnouncement(
        { ...base, correct: true, explanation: "Because." },
        choices,
        1,
      ),
    ).toBe("Correct! Because.");
    expect(
      verdictAnnouncement(
        { ...base, correct: false, explanation: null },
        choices,
        0,
      ),
    ).toBe("Not quite. The answer is B.");
  });

  it("words every error, and retries only the server and the network", () => {
    expect(errorMessage("season_changed")).toMatch(/new season/);
    expect(errorMessage(null)).toMatch(/not available/);
    expect(isRetryable({ status: 0, code: "network" })).toBe(true);
    expect(isRetryable({ status: 503, code: "unavailable" })).toBe(true);
    expect(isRetryable({ status: 409, code: "already_submitted" })).toBe(false);
    expect(isRetryable({ status: 422, code: "too_fast" })).toBe(false);
  });

  it("comes back to the game after sign-in", () => {
    expect(signInHref).toBe("/auth/sign-in?redirectTo=%2Fgame");
  });

  it("opens only http(s) sources", () => {
    expect(safeHttpUrl("https://example.test/a")).toBe(
      "https://example.test/a",
    );
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,x")).toBeNull();
    expect(safeHttpUrl("not a url")).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
});

describe("confetti", () => {
  it("places every piece the same way each time and keeps it inside the card", () => {
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const piece = confettiPiece(i);
      expect(piece).toEqual(confettiPiece(i));
      expect(piece.left).toBeGreaterThanOrEqual(2);
      expect(piece.left).toBeLessThanOrEqual(98);
      expect(piece.duration).toBeGreaterThanOrEqual(2.2);
      expect(piece.duration).toBeLessThanOrEqual(3.6);
      expect(piece.delay).toBeLessThanOrEqual(0.9);
      expect(piece.color).toMatch(/^var\(--/);
    }
    // Not all in one column.
    expect(
      new Set(
        Array.from({ length: CONFETTI_COUNT }, (_, i) => confettiPiece(i).left),
      ).size,
    ).toBeGreaterThan(20);
  });
});
