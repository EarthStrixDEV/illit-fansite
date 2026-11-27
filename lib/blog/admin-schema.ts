// Input rules for the admin Blog API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { SLUG_RE } from "@/lib/members/admin-view";
import { POST_STATUSES } from "./admin-view";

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

export const SLUG_MESSAGE =
  "Use lowercase letters, numbers and single hyphens, like era-recap-2026";

/** What POST (create) and PATCH (save) take: every field, because the form always sends them all. */
export const savePostSchema = z
  .object({
    title: required("Title", 200),
    slug: z
      .string({ error: "Slug is required" })
      .trim()
      .min(1, "Slug is required")
      .max(120, "Slug is too long")
      .regex(SLUG_RE, SLUG_MESSAGE),
    /** Blank means "use the first lines of the body". */
    excerpt: optionalText(300),
    bodyMd: z
      .string({ error: "Body is required" })
      .max(100_000, "Body is too long"),
    coverId: z.uuid().nullable(),
    memberId: z.uuid().nullable(),
    /** Tag slugs from the `tags` table. */
    tags: z
      .array(z.string().regex(SLUG_RE))
      .max(8, "At most 8 tags")
      .transform((slugs) => [...new Set(slugs)]),
    status: z.enum(POST_STATUSES),
    /** Blank on a published post means "now". A future time keeps the post hidden until then. */
    publishedAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .refine((v) => v.status !== "published" || v.bodyMd.trim() !== "", {
    path: ["bodyMd"],
    message: "Write the body before publishing",
  });

export type SavePost = z.output<typeof savePostSchema>;
export type SavePostBody = z.input<typeof savePostSchema>;

export const idSchema = z.uuid();

/** POST /api/admin/blog/jobs/[id]/review */
export const reviewSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    /** Blank means "now". */
    publishedAt: z.iso.datetime({ offset: true }).nullable().optional(),
    /** The editor saw the open checks and approves anyway. */
    confirmFlagged: z.boolean().optional(),
  }),
  z.object({ action: z.literal("reject") }),
  z.object({ action: z.literal("draft") }),
]);
export type ReviewBody = z.input<typeof reviewSchema>;
export type ReviewInput = z.output<typeof reviewSchema>;

/** POST /api/admin/blog/jobs/[id]/remove-paragraph: `text` guards against a body that changed since it was loaded. */
export const removeParagraphSchema = z.object({
  index: z.number().int().min(0),
  text: z.string().min(1),
});

// What the cron stored in ai_jobs.context. `reviewDraft` needs ids, titles and facts.
export const AiContextSchema = z.object({
  generatedAt: z.string(),
  items: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["album", "event", "member", "fandom"]),
      title: z.string(),
      facts: z.array(z.string()),
      url: z.string().optional(),
    }),
  ),
});
