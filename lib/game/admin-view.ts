// Types and pure helpers shared by the admin Game (quiz questions) API and screen.
import {
  MIN_QUESTIONS,
  QuizPayloadSchema,
  ROUND_SIZE,
  type QuizPayload,
} from "./types";

/**
 * How many questions the quiz may hold, active or not (broken rows count too). 200 is far more than a round of
 * 10 needs, and it keeps the list quick to scan and drag around.
 */
export const MAX_QUESTIONS = 200;

export const MAX_CHOICES = 4;
export const MIN_CHOICES = 2;

export const QUESTION_MAX = 200;
export const CHOICE_MAX = 80;
export const EXPLANATION_MAX = 300;

export const ACTIVE_NEEDS_SOURCE =
  "A question needs a source link before it can be active. Add one, or save it as inactive.";

/** A stored question as the admin API returns it (JSON-safe). */
type AdminQuestionBase = { id: string; sortOrder: number; isActive: boolean };
export type AdminQuestion = AdminQuestionBase &
  (
    | { broken: false; quiz: QuizPayload }
    /** The stored payload no longer passes the quiz schema. It is listed so an editor can fix or delete it. */
    | { broken: true; raw: unknown }
  );

export type AdminQuestionList = { items: AdminQuestion[] };

/** What the editor sends for create and update. */
export type QuestionBody = { payload: QuizPayload; isActive: boolean };

// ---------------------------------------------------------------- rules

export type QuestionField =
  "question" | "choices" | "answerIndex" | "explanation" | "sourceUrl";
export type QuestionIssue = { field: QuestionField; message: string };

const FIELDS: readonly string[] = [
  "question",
  "choices",
  "answerIndex",
  "explanation",
  "sourceUrl",
] satisfies QuestionField[];

const fieldOf = (path: PropertyKey[]): QuestionField =>
  FIELDS.includes(String(path[0])) ? (path[0] as QuestionField) : "question";

/** Every problem the quiz schema finds in a payload, one entry per issue, each on its own field. */
export function quizIssues(payload: unknown): QuestionIssue[] {
  const parsed = QuizPayloadSchema.safeParse(payload);
  if (parsed.success) return [];
  return parsed.error.issues.map((i) => ({
    field: fieldOf(i.path),
    message: i.message,
  }));
}

/** The rule that keeps unverified facts off the live game, or null when `isActive` is fine. */
export function activeIssue(
  isActive: boolean,
  sourceUrl: string | undefined,
): string | null {
  return isActive && !sourceUrl ? ACTIVE_NEEDS_SOURCE : null;
}

/**
 * The editable parts of whatever is stored, even when it no longer passes the schema, so an editor can repair a
 * broken question instead of retyping it. Anything of the wrong type is dropped.
 */
export function salvage(raw: unknown): {
  question: string;
  choices: string[];
  answerIndex: number;
  explanation: string;
  sourceUrl: string;
} {
  const o =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    question: text(o.question),
    choices: Array.isArray(o.choices)
      ? o.choices.filter((c): c is string => typeof c === "string")
      : [],
    answerIndex:
      typeof o.answerIndex === "number" && Number.isInteger(o.answerIndex)
        ? o.answerIndex
        : 0,
    explanation: text(o.explanation),
    sourceUrl: text(o.sourceUrl),
  };
}

// ---------------------------------------------------------------- list

/** What names a question in the list: its text, or a stand-in while it has none. */
export function questionName(q: AdminQuestion, index: number): string {
  const text = q.broken ? salvage(q.raw).question : q.quiz.question;
  return text.trim() || `Question ${index + 1} (no text)`;
}

export type Flag = { label: string; tone: "bad" | "warn" };

/** The one thing that needs an editor's attention on a row, or null. A broken row outranks a missing source. */
export function questionFlag(q: AdminQuestion): Flag | null {
  if (q.broken) return { label: "Broken", tone: "bad" };
  if (!q.quiz.sourceUrl)
    // Saving blocks an active question without a source, so an active one is a stored leftover: worse.
    return { label: "No source", tone: q.isActive ? "bad" : "warn" };
  return null;
}

export type GameSummary = {
  total: number;
  /** Valid and active: the questions a round can draw from. */
  active: number;
  inactive: number;
  broken: number;
  /** Valid questions without a source link. */
  noSource: number;
  /** True when the game can start. */
  canPlay: boolean;
  /** Questions in one round right now. */
  roundSize: number;
};

export function summarize(items: AdminQuestion[]): GameSummary {
  const valid = items.filter((q) => !q.broken);
  const active = valid.filter((q) => q.isActive).length;
  return {
    total: items.length,
    active,
    inactive: valid.length - active,
    broken: items.length - valid.length,
    noSource: valid.filter((q) => !q.broken && !q.quiz.sourceUrl).length,
    canPlay: active >= MIN_QUESTIONS,
    roundSize: Math.min(active, ROUND_SIZE),
  };
}

export type Notice = { tone: "bad" | "warn" | "ok"; message: string };

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** What to tell the editor about how many questions are live. */
export function gameNotice(s: GameSummary): Notice {
  if (!s.canPlay)
    return {
      tone: "bad",
      message: `${plural(s.active, "active question")}. The game needs at least ${MIN_QUESTIONS} to start, so nobody can play yet.`,
    };
  if (s.active < ROUND_SIZE)
    return {
      tone: "warn",
      message: `${plural(s.active, "active question")}. A round uses up to ${ROUND_SIZE}, so rounds have ${s.active} until you add more.`,
    };
  return {
    tone: "ok",
    message: `${s.active} active questions. A round uses up to ${ROUND_SIZE}.`,
  };
}
