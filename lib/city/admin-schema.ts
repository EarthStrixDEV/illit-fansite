// Input rules for the admin City API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { SPOT_STATUSES, spotIssues, type SpotFields } from "./admin-view";
import { LINK_TYPES } from "./types";

/** Optional text: blank becomes null. Lengths are checked by spotIssues. */
const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable();

const fields = {
  name: z.string().trim(),
  description: optionalText,
  posX: z.number("x must be a number"),
  posY: z.number("y must be a number"),
  posZ: z.number("Height must be a number"),
  scale: z.number("Scale must be a number"),
  colorHex: optionalText,
  modelId: z.uuid("Choose a model from the library").nullable(),
  linkType: z.enum(LINK_TYPES).nullable(),
  linkId: z.uuid("Choose the link target").nullable(),
  linkUrl: optionalText,
  status: z.enum(SPOT_STATUSES),
};

/** Turns the shared spot rules into zod issues, each on its own field. */
const applyRules = (value: Partial<SpotFields>, ctx: z.RefinementCtx) => {
  for (const { field, message } of spotIssues(value))
    ctx.addIssue({ code: "custom", path: [field], message });
};

/** POST body. A spot needs a name and a place; the rest defaults to a plain, unlinked draft. */
export const createSpotSchema = z
  .object({
    ...fields,
    description: fields.description.default(null),
    posZ: fields.posZ.default(0),
    scale: fields.scale.default(1),
    colorHex: fields.colorHex.default(null),
    modelId: fields.modelId.default(null),
    linkType: fields.linkType.default(null),
    linkId: fields.linkId.default(null),
    linkUrl: fields.linkUrl.default(null),
    status: fields.status.default("draft"),
  })
  .superRefine(applyRules);
export type CreateSpot = z.output<typeof createSpotSchema>;

/**
 * PATCH body: any subset of the fields, at least one. Rules that need two fields (publishing a linked spot) run
 * here only when both are sent; the query layer runs them again on the saved result.
 */
export const patchSpotSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  })
  .superRefine(applyRules);
export type PatchSpot = z.output<typeof patchSpotSchema>;

export const idSchema = z.uuid();
