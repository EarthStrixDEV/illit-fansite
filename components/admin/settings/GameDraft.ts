// The question editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import {
  MAX_CHOICES,
  MIN_CHOICES,
  activeIssue,
  quizIssues,
  salvage,
  type AdminQuestion,
  type QuestionBody,
  type QuestionField,
} from "@/lib/game/admin-view";

export type GameDraft = {
  question: string;
  choices: string[];
  answerIndex: number;
  explanation: string;
  sourceUrl: string;
  isActive: boolean;
};

/** A new question starts inactive: it needs a source before it can go live. */
export const emptyDraft = (): GameDraft => ({
  question: "",
  choices: ["", ""],
  answerIndex: 0,
  explanation: "",
  sourceUrl: "",
  isActive: false,
});

/** A broken row opens with whatever could be read from it, so it can be repaired. */
export function toDraft(q: AdminQuestion): GameDraft {
  const s = q.broken
    ? salvage(q.raw)
    : {
        question: q.quiz.question,
        choices: q.quiz.choices,
        answerIndex: q.quiz.answerIndex,
        explanation: q.quiz.explanation ?? "",
        sourceUrl: q.quiz.sourceUrl ?? "",
      };
  const choices = s.choices.slice(0, MAX_CHOICES);
  while (choices.length < MIN_CHOICES) choices.push("");
  return {
    ...s,
    choices,
    answerIndex:
      s.answerIndex < choices.length ? Math.max(0, s.answerIndex) : 0,
    isActive: q.isActive,
  };
}

/** The request body: trimmed, with a blank explanation or source left out. */
export function toBody(draft: GameDraft): QuestionBody {
  const explanation = draft.explanation.trim();
  const sourceUrl = draft.sourceUrl.trim();
  return {
    payload: {
      question: draft.question.trim(),
      choices: draft.choices.map((c) => c.trim()),
      answerIndex: draft.answerIndex,
      ...(explanation ? { explanation } : {}),
      ...(sourceUrl ? { sourceUrl } : {}),
    },
    isActive: draft.isActive,
  };
}

export const isDirty = (a: GameDraft, b: GameDraft): boolean =>
  JSON.stringify(a) !== JSON.stringify(b);

export const addChoice = (d: GameDraft): GameDraft =>
  d.choices.length >= MAX_CHOICES ? d : { ...d, choices: [...d.choices, ""] };

/** Removing the right answer moves the mark to the first choice; removing one above it keeps the mark on its text. */
export function removeChoice(d: GameDraft, index: number): GameDraft {
  if (d.choices.length <= MIN_CHOICES) return d;
  return {
    ...d,
    choices: d.choices.filter((_, i) => i !== index),
    answerIndex:
      index === d.answerIndex
        ? 0
        : index < d.answerIndex
          ? d.answerIndex - 1
          : d.answerIndex,
  };
}

export type GameErrors = Partial<Record<QuestionField, string>> & {
  /** True when any field has an error. */
  any: boolean;
};

/** The same rules the API applies (the quiz schema, and an active question needs a source). */
export function validate(draft: GameDraft): GameErrors {
  const body = toBody(draft);
  const errors: GameErrors = { any: false };
  for (const { field, message } of quizIssues(body.payload))
    errors[field] ??= message;
  const needsSource = activeIssue(body.isActive, body.payload.sourceUrl);
  if (needsSource) errors.sourceUrl ??= needsSource;
  errors.any = Object.keys(errors).some(
    (k) => k !== "any" && errors[k as keyof GameErrors],
  );
  return errors;
}
