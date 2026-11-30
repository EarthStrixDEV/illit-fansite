// Imports data/content/images.json: openly licensed photos (Wikimedia Commons) as `media` rows, member
// avatar/cover links, and draft `photos` rows for gallery images. Safe to rerun: media is upserted by `path`,
// avatar/cover are only filled when the member has none, and a media row that already has a photo is left alone.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { media, members, photos } from "../../lib/db/schema";
import {
  CONTENT_DIR,
  readContent,
  sourceUrl,
  type ContentDb,
  type ImportResult,
} from "./shared";

const MEMBER_SLUGS = ["yunah", "minju", "moka", "wonhee", "iroha"] as const;

/** Licences the site accepts for a copied image. NC, ND, GFDL-only and unknown never pass. */
const OPEN_LICENCE = /^(public domain|cc0.*|cc by(-sa)?\s+\d\.\d)$/i;

const commonsFileUrl = sourceUrl.refine(
  (v) => new URL(v).hostname === "commons.wikimedia.org",
  "sourceUrl must be the Commons file page",
);

const imageSchema = z
  .object({
    file: z
      .string()
      .regex(/^\/images\/commons\/[a-z0-9][a-z0-9-]*\.[a-z0-9]+$/),
    path: z.string().regex(/^commons\/[a-z0-9][a-z0-9-]*\.[a-z0-9]+$/),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    alt: z.string().trim().min(1).max(300),
    credit: z.string().trim().min(1).max(300),
    licenceName: z.string().trim().regex(OPEN_LICENCE, "Not an open licence"),
    licenceUrl: sourceUrl,
    sourceUrl: commonsFileUrl,
    kind: z.literal("photos"),
    subjects: z
      .array(z.enum([...MEMBER_SLUGS, "group"]))
      .min(1)
      .refine((s) => !s.includes("group") || s.length === 1, {
        message: '"group" cannot be combined with member slugs',
      })
      .refine((s) => new Set(s).size === s.length, {
        message: "Duplicate subject",
      }),
    takenOn: z.iso.date().nullable(),
    caption: z.string().trim().min(1).max(300).nullable(),
    use: z.enum(["avatar", "cover", "gallery"]),
  })
  .refine((i) => i.file.slice("/images/".length) === i.path, {
    message: "path must be file without the /images/ prefix",
    path: ["path"],
  })
  .refine((i) => i.credit.endsWith(` / Wikimedia Commons / ${i.licenceName}`), {
    message: 'credit must end with " / Wikimedia Commons / <licenceName>"',
    path: ["credit"],
  });

const fileSchema = z.array(imageSchema).superRefine((list, ctx) => {
  const seen = new Set<string>();
  list.forEach((img, i) => {
    if (seen.has(img.path))
      ctx.addIssue({
        code: "custom",
        message: `Duplicate path ${img.path}`,
        path: [i, "path"],
      });
    seen.add(img.path);
  });
});

export type ImageEntry = z.infer<typeof imageSchema>;

/** `dir` is only for tests; `npm run db:import` uses data/content. */
export async function importImages(
  db: ContentDb,
  dir: string = CONTENT_DIR,
): Promise<ImportResult> {
  const list = await readContent("images", fileSchema, dir);
  const result: ImportResult = { created: 0, updated: 0 };
  if (!list || list.length === 0) return result;

  await db.transaction(async (tx) => {
    const memberRows = await tx
      .select({
        id: members.id,
        slug: members.slug,
        avatarId: members.avatarId,
        coverId: members.coverId,
      })
      .from(members);
    const bySlug = new Map(memberRows.map((m) => [m.slug, m]));

    for (const img of list) {
      const missing = img.subjects.filter(
        (s) => s !== "group" && !bySlug.has(s),
      );
      if (missing.length)
        throw new Error(
          `images.json ${img.path}: unknown member ${missing.join(", ")} (run the seed first)`,
        );

      const values = {
        path: img.path,
        url: img.file,
        mimeType: img.mimeType,
        width: img.width,
        height: img.height,
        alt: img.alt,
        credit: img.credit,
        kind: img.kind,
        license: "licensed",
        sourceUrl: img.sourceUrl,
      };
      const [existing] = await tx
        .select()
        .from(media)
        .where(eq(media.path, img.path));
      let mediaId: string;
      if (existing) {
        mediaId = existing.id;
        const changed = (Object.keys(values) as (keyof typeof values)[]).some(
          (k) => existing[k] !== values[k],
        );
        if (changed) {
          await tx.update(media).set(values).where(eq(media.id, mediaId));
          result.updated++;
        }
      } else {
        const [row] = await tx
          .insert(media)
          .values(values)
          .returning({ id: media.id });
        mediaId = row.id;
        result.created++;
      }

      const single = img.subjects.length === 1 ? img.subjects[0] : null;
      const owner = single && single !== "group" ? bySlug.get(single) : null;

      if (img.use === "avatar" && owner && !owner.avatarId) {
        await tx
          .update(members)
          .set({ avatarId: mediaId })
          .where(eq(members.id, owner.id));
        owner.avatarId = mediaId;
      }
      if (img.use === "cover" && owner && !owner.coverId) {
        await tx
          .update(members)
          .set({ coverId: mediaId })
          .where(eq(members.id, owner.id));
        owner.coverId = mediaId;
      }

      if (img.use === "gallery") {
        const [have] = await tx
          .select({ id: photos.id })
          .from(photos)
          .where(eq(photos.mediaId, mediaId))
          .limit(1);
        if (!have) {
          // A group photo has no member ids: the member filters skip it and the main feed shows it.
          const memberIds = img.subjects
            .filter((s) => s !== "group")
            .map((s) => bySlug.get(s)!.id);
          await tx.insert(photos).values({
            mediaId,
            memberIds,
            caption: img.caption,
            takenOn: img.takenOn,
            status: "draft",
          });
        }
      }
    }
  });

  return result;
}
