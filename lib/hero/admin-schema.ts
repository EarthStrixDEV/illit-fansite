// Input rules for the admin Hero slides API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { HERO_STATUSES, slideIssues, type SlideFields } from "./admin-view";

/** Optional text: blank becomes null. Lengths are checked by slideIssues. */
const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable();

/** An ISO 8601 instant with an offset ("2026-12-01T02:00:00.000Z"), or null for no limit. */
const instant = z.iso
  .datetime({ offset: true, error: "Use a valid date and time" })
  .nullable();

const fields = {
  imageId: z.uuid("Choose an image"),
  headline: optionalText,
  subline: optionalText,
  ctaLabel: optionalText,
  ctaUrl: optionalText,
  showFrom: instant,
  showUntil: instant,
  status: z.enum(HERO_STATUSES),
};

/** Turns the shared slide rules into zod issues, each on its own field. */
const applyRules = (value: Partial<SlideFields>, ctx: z.RefinementCtx) => {
  for (const { field, message } of slideIssues(value))
    ctx.addIssue({ code: "custom", path: [field], message });
};

/** POST body. Only the image is needed; text and times default to blank and the slide to a draft. */
export const createSlideSchema = z
  .object({
    ...fields,
    headline: fields.headline.default(null),
    subline: fields.subline.default(null),
    ctaLabel: fields.ctaLabel.default(null),
    ctaUrl: fields.ctaUrl.default(null),
    showFrom: fields.showFrom.default(null),
    showUntil: fields.showUntil.default(null),
    status: fields.status.default("draft"),
  })
  .superRefine(applyRules);
export type CreateSlide = z.output<typeof createSlideSchema>;

/**
 * PATCH body: any subset of the fields, at least one. Rules that need two fields (button text and link, the
 * time window) run here only when both are sent; the query layer runs them again on the saved result.
 */
export const patchSlideSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  })
  .superRefine(applyRules);
export type PatchSlide = z.output<typeof patchSlideSchema>;

export const reorderSchema = z.object({
  ids: z
    .array(z.uuid())
    .min(1, "Send at least one id")
    .max(50)
    .refine((a) => new Set(a).size === a.length, "Duplicate ids"),
});

export const idSchema = z.uuid();
