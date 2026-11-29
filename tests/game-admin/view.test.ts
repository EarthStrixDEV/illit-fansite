import { describe, expect, it } from "vitest";
import {
  addChoice,
  emptyDraft,
  isDirty,
  removeChoice,
  toBody,
  toDraft,
  validate,
} from "@/components/admin/settings/GameDraft";
import {
  ACTIVE_NEEDS_SOURCE,
  MAX_QUESTIONS,
  activeIssue,
  gameNotice,
  questionFlag,
  questionName,
  quizIssues,
  salvage,
  summarize,
  type AdminQuestion,
} from "@/lib/game/admin-view";
import { MIN_QUESTIONS, ROUND_SIZE } from "@/lib/game/types";
import { sample } from "./helpers";

let n = 0;
const q = (
  over: { isActive?: boolean; sourceUrl?: string | null } = {},
): AdminQuestion => ({
  id: `id-${n++}`,
  sortOrder: n,
  isActive: over.isActive ?? true,
  broken: false,
  quiz: {
    question: "Sample?",
    choices: ["Green", "Purple", "Orange"],
    answerIndex: 0,
    ...(over.sourceUrl === null
      ? {}
      : { sourceUrl: over.sourceUrl ?? "https://example.com/colors" }),
  },
});
const broken = (raw: unknown, isActive = true): AdminQuestion => ({
  id: `id-${n++}`,
  sortOrder: n,
  isActive,
  broken: true,
  raw,
});

describe("cap", () => {
  it("is 200", () => expect(MAX_QUESTIONS).toBe(200));
});

describe("summarize and gameNotice", () => {
  it("counts only valid active questions as playable", () => {
    const s = summarize([
      q(),
      q({ isActive: false }),
      q({ sourceUrl: null, isActive: false }),
      broken({ question: "x" }),
    ]);
    expect(s).toMatchObject({
      total: 4,
      active: 1,
      inactive: 2,
      broken: 1,
      noSource: 1,
      canPlay: false,
      roundSize: 1,
    });
  });

  it("warns that the game will not start under the minimum, with the real numbers", () => {
    const none = gameNotice(summarize([]));
    expect(none.tone).toBe("bad");
    expect(none.message).toMatch(/0 active questions/);
    expect(none.message).toContain(`at least ${MIN_QUESTIONS}`);

    const two = gameNotice(summarize([q(), q()]));
    expect(two.tone).toBe("bad");
    expect(two.message).toMatch(/^2 active questions/);

    const one = gameNotice(summarize([q()]));
    expect(one.message).toMatch(/^1 active question\./);
  });

  it("is only a warning between the minimum and a full round, and fine from a full round", () => {
    const three = summarize([q(), q(), q()]);
    expect(three.canPlay).toBe(true);
    expect(gameNotice(three)).toMatchObject({ tone: "warn" });
    expect(gameNotice(three).message).toContain(`up to ${ROUND_SIZE}`);

    const many = summarize(Array.from({ length: 25 }, () => q()));
    expect(many.roundSize).toBe(ROUND_SIZE);
    expect(gameNotice(many).tone).toBe("ok");
  });

  it("does not count an inactive or broken question toward the minimum", () => {
    const s = summarize([q(), q(), q({ isActive: false }), broken({})]);
    expect(s.canPlay).toBe(false);
  });
});

describe("questionFlag and questionName", () => {
  it("flags a broken row first, then a missing source", () => {
    expect(questionFlag(broken({ question: "x" }))).toEqual({
      label: "Broken",
      tone: "bad",
    });
    expect(questionFlag(q({ sourceUrl: null, isActive: false }))).toEqual({
      label: "No source",
      tone: "warn",
    });
    // Saving refuses this state, so a stored one is a leftover that is live without a source.
    expect(questionFlag(q({ sourceUrl: null, isActive: true }))?.tone).toBe(
      "bad",
    );
    expect(questionFlag(q())).toBeNull();
  });

  it("names a broken row from what can be read, else a stand-in", () => {
    expect(questionName(broken({ question: "Readable text" }), 0)).toBe(
      "Readable text",
    );
    expect(questionName(broken("nonsense"), 2)).toBe("Question 3 (no text)");
    expect(questionName(broken({ question: 7 }), 0)).toBe(
      "Question 1 (no text)",
    );
  });
});

describe("salvage", () => {
  it("keeps readable fields and drops anything of the wrong type", () => {
    expect(
      salvage({
        question: "Q",
        choices: ["a", 3, "b"],
        answerIndex: 9,
        explanation: 5,
        sourceUrl: "https://example.com",
      }),
    ).toEqual({
      question: "Q",
      choices: ["a", "b"],
      answerIndex: 9,
      explanation: "",
      sourceUrl: "https://example.com",
    });
  });

  it("returns empty fields for anything that is not an object", () => {
    for (const raw of [null, "str", 4, [], undefined])
      expect(salvage(raw)).toEqual({
        question: "",
        choices: [],
        answerIndex: 0,
        explanation: "",
        sourceUrl: "",
      });
  });
});

describe("quizIssues and activeIssue", () => {
  it("is empty for a valid question", () => {
    expect(quizIssues(sample())).toEqual([]);
  });

  it("puts each problem on its field", () => {
    expect(quizIssues(sample({ answerIndex: 3 }))).toEqual([
      expect.objectContaining({ field: "answerIndex" }),
    ]);
    expect(quizIssues(sample({ choices: ["Same", "same"] }))).toEqual([
      expect.objectContaining({ field: "choices" }),
    ]);
    expect(quizIssues(sample({ sourceUrl: "ftp://example.com" }))).toEqual([
      expect.objectContaining({ field: "sourceUrl" }),
    ]);
    expect(quizIssues(sample({ question: " " }))).toEqual([
      expect.objectContaining({ field: "question" }),
    ]);
    expect(quizIssues(sample({ explanation: "x".repeat(301) }))).toEqual([
      expect.objectContaining({ field: "explanation" }),
    ]);
  });

  it("an active question needs a source", () => {
    expect(activeIssue(true, undefined)).toBe(ACTIVE_NEEDS_SOURCE);
    expect(activeIssue(true, "https://example.com")).toBeNull();
    expect(activeIssue(false, undefined)).toBeNull();
  });
});

describe("editor draft", () => {
  it("starts inactive with two blank choices, and is not valid yet", () => {
    const d = emptyDraft();
    expect(d).toMatchObject({ isActive: false, choices: ["", ""] });
    const e = validate(d);
    expect(e.any).toBe(true);
    expect(e.question).toBeTruthy();
    expect(e.choices).toBeTruthy();
  });

  it("builds a trimmed body and leaves out a blank explanation and source", () => {
    const d = {
      ...emptyDraft(),
      question: "  Sample?  ",
      choices: [" One ", "Two "],
      explanation: "  ",
      sourceUrl: "",
    };
    expect(toBody(d)).toEqual({
      payload: { question: "Sample?", choices: ["One", "Two"], answerIndex: 0 },
      isActive: false,
    });
    expect(validate(d).any).toBe(false);
  });

  it("refuses active without a source on the source field, and accepts it with one", () => {
    const d = {
      ...emptyDraft(),
      question: "Sample?",
      choices: ["One", "Two"],
      isActive: true,
    };
    expect(validate(d).sourceUrl).toBe(ACTIVE_NEEDS_SOURCE);
    expect(validate({ ...d, sourceUrl: "https://example.com/a" }).any).toBe(
      false,
    );
  });

  it("round-trips a saved question and tracks changes", () => {
    const saved = q();
    const draft = toDraft(saved);
    expect(toBody(draft)).toEqual({
      payload: {
        question: "Sample?",
        choices: ["Green", "Purple", "Orange"],
        answerIndex: 0,
        sourceUrl: "https://example.com/colors",
      },
      isActive: true,
    });
    expect(isDirty(draft, toDraft(saved))).toBe(false);
    expect(isDirty({ ...draft, question: "Changed?" }, draft)).toBe(true);
  });

  it("opens a broken question with what could be read, padded to two choices", () => {
    const d = toDraft(
      broken({ question: "Sample?", choices: ["Only"], answerIndex: 5 }),
    );
    expect(d.question).toBe("Sample?");
    expect(d.choices).toEqual(["Only", ""]);
    expect(d.answerIndex).toBe(0);
    expect(d.isActive).toBe(true);
  });

  it("adds up to four choices and removes down to two", () => {
    let d = emptyDraft();
    d = addChoice(addChoice(addChoice(d)));
    expect(d.choices).toHaveLength(4);
    expect(addChoice(d).choices).toHaveLength(4);
    d = removeChoice(removeChoice(d, 0), 0);
    expect(d.choices).toHaveLength(2);
    expect(removeChoice(d, 0).choices).toHaveLength(2);
  });

  it("keeps the right-answer mark on its text when an earlier choice goes", () => {
    const d = { ...emptyDraft(), choices: ["a", "b", "c"], answerIndex: 2 };
    expect(removeChoice(d, 0)).toMatchObject({
      choices: ["b", "c"],
      answerIndex: 1,
    });
    expect(removeChoice(d, 1)).toMatchObject({
      choices: ["a", "c"],
      answerIndex: 1,
    });
    expect(removeChoice(d, 2)).toMatchObject({
      choices: ["a", "b"],
      answerIndex: 0,
    });
  });
});
