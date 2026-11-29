import { z } from "zod";
import { MEDIA_KINDS, MEDIA_LICENSES, needsAlt } from "./types";

const required = (what: string) =>
  z
    .string({ error: `${what} is required` })
    .trim()
    .min(1, `${what} is required`);

const httpUrl = z
  .string()
  .trim()
  .pipe(z.url({ protocol: /^https?$/, error: "Must be an http(s) URL" }));

/** Text fields of an upload (multipart: `alt`, `credit`, `kind`, `license`, `source_url`). */
export const uploadFieldsSchema = z
  .object({
    alt: required("alt").optional(),
    credit: required("credit"),
    kind: z.enum(MEDIA_KINDS).default("photos"),
    license: z.enum(MEDIA_LICENSES).default("todo"),
    sourceUrl: httpUrl.optional(),
  })
  // Alt text describes an image; a 3D model is never shown as one.
  .refine((v) => !needsAlt(v.kind) || v.alt !== undefined, {
    path: ["alt"],
    error: "alt is required",
  });
export type UploadFields = z.infer<typeof uploadFieldsSchema>;

/** PATCH body: any subset of the editable fields; `sourceUrl: null` clears it. */
export const patchSchema = z
  .object({
    alt: required("alt"),
    credit: required("credit"),
    kind: z.enum(MEDIA_KINDS),
    license: z.enum(MEDIA_LICENSES),
    sourceUrl: httpUrl.nullable(),
  })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  });
export type MediaPatch = z.infer<typeof patchSchema>;

/** GET /api/admin/media query string. */
export const listQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  kind: z.enum(MEDIA_KINDS).optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export const idSchema = z.uuid();
