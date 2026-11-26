// Input rules for the admin Members API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { COLOR_RE, MEMBER_STATUSES, SLUG_RE } from "./admin-view";

const required = (what: string, max: number) =>
  z
    .string({ error: `${what} is required` })
    .trim()
    .min(1, `${what} is required`)
    .max(max, `${what} is too long`);

/** Optional text: blank becomes null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Too long")
    .transform((v) => (v === "" ? null : v))
    .nullable();

const isHttpUrl = (v: string) =>
  z.url({ protocol: /^https?$/ }).safeParse(v).success;

/** A source link: an http(s) URL, or blank (saved as null; publishing needs one). */
const sourceUrl = z
  .string()
  .trim()
  .max(2000, "Too long")
  .refine((v) => v === "" || isHttpUrl(v), "Must be an http(s) URL")
  .transform((v) => (v === "" ? null : v))
  .nullable();

export const factInputSchema = z.object({
  label: required("Label", 60),
  value: required("Value", 500),
  sourceUrl: sourceUrl.default(null),
});
export type FactInput = z.infer<typeof factInputSchema>;

const factsSchema = z.array(factInputSchema).max(30, "Too many facts");

const memberFields = {
  slug: z
    .string({ error: "Slug is required" })
    .trim()
    .min(1, "Slug is required")
    .max(60, "Slug is too long")
    .regex(SLUG_RE, "Use lowercase letters, numbers and single hyphens"),
  stageName: required("Stage name", 80),
  nameNative: optionalText(80),
  realName: optionalText(120),
  birthDate: z.iso.date("Use a valid date (YYYY-MM-DD)").nullable(),
  nationality: optionalText(80),
  position: z
    .array(required("Position", 60))
    .max(10, "Too many positions")
    .refine((a) => new Set(a).size === a.length, "Positions must be unique"),
  colorHex: z.string().regex(COLOR_RE, "Use a color like #FFB3D1"),
  bio: optionalText(4000),
  avatarId: z.uuid().nullable(),
  coverId: z.uuid().nullable(),
  status: z.enum(MEMBER_STATUSES),
};

/** POST body. Only slug, stageName and colorHex are required; the rest default to empty / draft. */
export const createMemberSchema = z.object({
  ...memberFields,
  nameNative: memberFields.nameNative.default(null),
  realName: memberFields.realName.default(null),
  birthDate: memberFields.birthDate.default(null),
  nationality: memberFields.nationality.default(null),
  position: memberFields.position.default([]),
  bio: memberFields.bio.default(null),
  avatarId: memberFields.avatarId.default(null),
  coverId: memberFields.coverId.default(null),
  status: memberFields.status.default("draft"),
  facts: factsSchema.default([]),
});
export type CreateMember = z.infer<typeof createMemberSchema>;

/** PATCH body: any subset of the member fields; `facts`, when present, replaces the whole list in order. */
export const patchMemberSchema = z
  .object({ ...memberFields, facts: factsSchema })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  });
export type PatchMember = z.infer<typeof patchMemberSchema>;

/** PUT /reorder body: every member id, in the new order. */
export const reorderSchema = z.object({
  ids: z
    .array(z.uuid())
    .min(1, "Send at least one id")
    .max(200)
    .refine((a) => new Set(a).size === a.length, "Duplicate ids"),
});

export const idSchema = z.uuid();
