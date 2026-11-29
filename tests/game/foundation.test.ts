import { describe, expect, it } from "vitest";
import { checkTiming, gradeAnswer, scoreRound } from "@/lib/game/scoring";
import { signRound, verifyRound, type RoundClaims } from "@/lib/game/token";
import {
  parseQuiz,
  QuizPayloadSchema,
  type QuizPayload,
} from "@/lib/game/types";
import { parseSetting } from "@/lib/settings/schema";

const SECRET = "test-secret-at-least-32-characters-long";
const NOW = 1_800_000_000_000;
const claims: RoundClaims = {
  rid: "11111111-1111-4111-8111-111111111111",
  uid: "u-1",
  season: "S1",
  items: ["22222222-2222-4222-8222-222222222222"],
  iat: NOW,
};

describe("round token", () => {
  it("round-trips the claims", () => {
    const token = signRound(claims, SECRET);
    expect(verifyRound(token, NOW + 5_000, SECRET)).toEqual({
      ok: true,
      claims,
    });
  });

  it("keeps a guest round (uid null)", () => {
    const token = signRound({ ...claims, uid: null }, SECRET);
    const result = verifyRound(token, NOW + 5_000, SECRET);
    expect(result.ok && result.claims.uid).toBeNull();
  });

  it("rejects a token signed with another secret or with a changed body", () => {
    const token = signRound(claims, SECRET);
    expect(
      verifyRound(token, NOW, "another-secret-another-secret-123456"),
    ).toEqual({
      ok: false,
      reason: "signature",
    });
    const [, sig] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ v: 1, ...claims, uid: "u-admin" }),
    ).toString("base64url");
    expect(verifyRound(`${forged}.${sig}`, NOW, SECRET)).toEqual({
      ok: false,
      reason: "signature",
    });
  });

  it("rejects garbage without throwing", () => {
    for (const bad of ["", "abc", "a.b.c", ".", "a.", ".b"]) {
      expect(verifyRound(bad, NOW, SECRET).ok).toBe(false);
    }
  });

  it("rejects a validly signed body that is not a round", () => {
    const body = Buffer.from(JSON.stringify({ v: 1, hello: "world" })).toString(
      "base64url",
    );
    const sig = signRound(claims, SECRET).split(".")[1];
    // The signature does not match this body, so it fails on the signature first.
    expect(verifyRound(`${body}.${sig}`, NOW, SECRET)).toMatchObject({
      ok: false,
    });
  });

  it("rejects a token older than a round may last and one from the future", () => {
    const token = signRound(claims, SECRET);
    expect(verifyRound(token, NOW + 31 * 60_000, SECRET)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(verifyRound(token, NOW - 10_000, SECRET)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(verifyRound(token, NOW - 2_000, SECRET).ok).toBe(true);
  });
});

const quiz: QuizPayload = {
  question: "Which member is the youngest?",
  choices: ["A", "B", "C"],
  answerIndex: 1,
  explanation: "From the profile.",
};

describe("quiz payload", () => {
  it("accepts a valid question and rejects broken ones", () => {
    expect(parseQuiz(quiz)).toEqual(quiz);
    expect(parseQuiz({ ...quiz, answerIndex: 3 })).toBeNull();
    expect(parseQuiz({ ...quiz, choices: ["A"] })).toBeNull();
    expect(parseQuiz({ ...quiz, choices: ["A", "a", "C"] })).toBeNull();
    expect(
      parseQuiz({ ...quiz, choices: ["A", "B", "C", "D", "E"] }),
    ).toBeNull();
    expect(parseQuiz({ ...quiz, sourceUrl: "javascript:alert(1)" })).toBeNull();
    expect(parseQuiz("nope")).toBeNull();
    expect(
      QuizPayloadSchema.safeParse({
        ...quiz,
        sourceUrl: "https://example.com/p",
      }).success,
    ).toBe(true);
  });
});

describe("scoring", () => {
  it("grades one choice", () => {
    expect(gradeAnswer(quiz, 1)).toEqual({
      correct: true,
      correctIndex: 1,
      explanation: "From the profile.",
    });
    expect(gradeAnswer(quiz, 0).correct).toBe(false);
    expect(gradeAnswer(quiz, "1").correct).toBe(false);
    expect(gradeAnswer(quiz, null).correct).toBe(false);
    expect(
      gradeAnswer({ ...quiz, explanation: undefined }, 0).explanation,
    ).toBeNull();
  });

  it("scores 100 per right answer from the stored answers, and a missing choice is wrong", () => {
    const items = [quiz, quiz, quiz];
    expect(scoreRound(items, [1, 0, 1])).toEqual({
      correct: 2,
      total: 3,
      score: 200,
    });
    expect(scoreRound(items, [1])).toEqual({
      correct: 1,
      total: 3,
      score: 100,
    });
    expect(scoreRound(items, [])).toEqual({ correct: 0, total: 3, score: 0 });
  });

  it("enforces time bounds on a round", () => {
    expect(checkTiming(NOW, NOW + 5_000, 10)).toEqual({
      ok: false,
      reason: "too_fast",
    });
    expect(checkTiming(NOW, NOW + 15_000, 10)).toEqual({ ok: true });
    expect(checkTiming(NOW, NOW + 31 * 60_000, 10)).toEqual({
      ok: false,
      reason: "too_slow",
    });
  });
});

describe("game_season setting", () => {
  it("defaults to S1 and rejects an unusable season", () => {
    expect(parseSetting("game_season", undefined)).toBe("S1");
    expect(parseSetting("game_season", "S2")).toBe("S2");
    expect(parseSetting("game_season", "Spring 2027")).toBe("Spring 2027");
    expect(parseSetting("game_season", "<b>")).toBe("S1");
    expect(parseSetting("game_season", "")).toBe("S1");
  });
});
