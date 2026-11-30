// Imports data/content/members.json: fills the existing member rows (by slug) with the sourced profile values and
// replaces each member's facts with the sourced ones. It never touches status, color_hex, avatar, cover or sort order.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { memberFacts, members } from "../../lib/db/schema";
import {
  readContent,
  sourceUrl,
  type ContentDb,
  type ImportResult,
} from "./shared";

const memberFactSchema = z.object({
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(300),
  sourceUrl,
  sortOrder: z.number().int().min(0),
});

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, "Not a real date");

export const memberRowSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  stageName: z.string().trim().min(1).max(80),
  nameNative: z.string().trim().min(1).max(80).nullable(),
  realName: z.string().trim().min(1).max(120).nullable(),
  birthDate: isoDate.nullable(),
  nationality: z.string().trim().min(1).max(80).nullable(),
  position: z.array(z.string().trim().min(1).max(60)),
  bio: z.string().trim().min(1).max(400),
  facts: z.array(memberFactSchema).min(4).max(8),
});

export const membersFileSchema = z
  .array(memberRowSchema)
  .superRefine((rows, ctx) => {
    const seen = new Set<string>();
    rows.forEach((r, i) => {
      if (seen.has(r.slug))
        ctx.addIssue({
          code: "custom",
          path: [i, "slug"],
          message: "Duplicate slug",
        });
      seen.add(r.slug);
    });
  });

export type MemberContent = z.infer<typeof membersFileSchema>[number];

/**
 * Updates the member rows named in the file and replaces their facts. A slug with no row is skipped (the seed
 * creates the rows). Rerunning gives the same rows; `updated` counts the members written on each run.
 * Everything runs in one transaction, so a failure leaves the old facts in place.
 */
export async function importMembers(db: ContentDb): Promise<ImportResult> {
  const rows = await readContent("members", membersFileSchema);
  if (!rows) return { created: 0, updated: 0 };

  let updated = 0;
  await db.transaction(async (tx) => {
    for (const m of rows) {
      const [existing] = await tx
        .select({ id: members.id })
        .from(members)
        .where(eq(members.slug, m.slug));
      if (!existing) continue;

      await tx.delete(memberFacts).where(eq(memberFacts.memberId, existing.id));
      await tx.insert(memberFacts).values(
        m.facts.map((f) => ({
          memberId: existing.id,
          label: f.label,
          value: f.value,
          sourceUrl: f.sourceUrl,
          sortOrder: f.sortOrder,
        })),
      );
      await tx
        .update(members)
        .set({
          stageName: m.stageName,
          nameNative: m.nameNative,
          realName: m.realName,
          birthDate: m.birthDate,
          nationality: m.nationality,
          position: m.position,
          bio: m.bio,
        })
        .where(eq(members.id, existing.id));
      updated += 1;
    }
  });
  return { created: 0, updated };
}
