// Input rules for the admin Pages API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import {
  BODY_MAX,
  PAGE_STATUSES,
  SLUG_MAX,
  SLUG_RE,
  TITLE_MAX,
} from "./admin-view";

const title = z
  .string({ error: "Title is required" })
  .trim()
  .min(1, "Title is required")
  .max(TITLE_MAX, "Title is too long");

const slug = z
  .string({ error: "Slug is required" })
  .trim()
  .min(1, "Slug is required")
  .max(SLUG_MAX, "Slug is too long")
  .regex(SLUG_RE, "Use lowercase letters, numbers and single dashes");

const bodyMd = z
  .string({ error: "Body must be text" })
  .max(
    BODY_MAX,
    `The page is longer than ${BODY_MAX.toLocaleString("en")} characters`,
  )
  // Postgres text cannot hold a NUL character.
  .refine(
    (v) => !v.includes("\u0000"),
    "The page contains an invalid character",
  );

const fields = {
  slug,
  title,
  bodyMd,
  status: z.enum(PAGE_STATUSES),
};

/** POST body: slug and title are needed; the body starts empty and the page starts as a draft. */
export const createPageSchema = z.object({
  ...fields,
  bodyMd: fields.bodyMd.default(""),
  status: fields.status.default("draft"),
});
export type CreatePage = z.output<typeof createPageSchema>;

/** PATCH body: any subset of the fields, at least one. */
export const patchPageSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  });
export type PatchPage = z.output<typeof patchPageSchema>;

export const idSchema = z.uuid();
