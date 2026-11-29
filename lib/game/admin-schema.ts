// Input rules for the admin Game API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { ACTIVE_NEEDS_SOURCE, MAX_QUESTIONS } from "./admin-view";
import { QuizPayloadSchema, type QuizPayload } from "./types";

/** A blank explanation or source means "not given": the stored payload never holds "". */
const dropBlank = (value: unknown): unknown => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return value;
  const out: Record<string, unknown> = { ...value };
  for (const key of ["explanation", "sourceUrl"]) {
    const v = out[key];
    if (typeof v === "string" && v.trim() === "") delete out[key];
  }
  return out;
};

const payload = z.preprocess(dropBlank, QuizPayloadSchema);

/** Unverified facts must not go live: an active question needs a source. */
const needsSource = (
  v: { payload?: QuizPayload; isActive?: boolean },
  ctx: z.RefinementCtx,
) => {
  if (v.isActive && v.payload && !v.payload.sourceUrl)
    ctx.addIssue({
      code: "custom",
      path: ["payload", "sourceUrl"],
      message: ACTIVE_NEEDS_SOURCE,
    });
};

/** POST body. A new question is inactive unless the body says otherwise. */
export const createQuestionSchema = z
  .object({ payload, isActive: z.boolean().default(false) })
  .superRefine(needsSource);
export type CreateQuestion = z.output<typeof createQuestionSchema>;

/**
 * PATCH body: a whole new payload and/or the active flag, at least one. When only `isActive` is sent the source
 * is not known here, so the query layer runs the same rule on the saved result.
 */
export const patchQuestionSchema = z
  .object({ payload: payload.optional(), isActive: z.boolean().optional() })
  .refine((v) => v.payload !== undefined || v.isActive !== undefined, {
    error: "Nothing to update",
  })
  .superRefine(needsSource);
export type PatchQuestion = z.output<typeof patchQuestionSchema>;

export const reorderSchema = z.object({
  ids: z
    .array(z.uuid())
    .min(1, "Send at least one id")
    .max(MAX_QUESTIONS)
    .refine((a) => new Set(a).size === a.length, "Duplicate ids"),
});

export const idSchema = z.uuid();
