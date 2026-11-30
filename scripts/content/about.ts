// Importer for the About page: data/content/about.json -> the `about` row of `pages` and the `social_links` and
// `fandom` rows of `site_settings`. Idempotent: rerunning changes nothing. A new page row is a draft; the status of an
// existing row (an editor may have published it) is never touched. Nav, footer and site name are not written, and
// `fandom.color` keeps whatever value the row already has.
import { eq } from "drizzle-orm";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { pages, siteSettings } from "../../lib/db/schema";
import { SETTING_DEFAULTS, SETTING_SCHEMAS } from "../../lib/settings/schema";
import {
  readContent,
  sourceUrl,
  type ContentDb,
  type ImportResult,
} from "./shared";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]; // prettier-ignore

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, "Not a calendar date");

/** A milestone date: a day, or only a month when the day is not confirmed. */
const milestoneDate = z.union([
  isoDay,
  z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM-DD or YYYY-MM"),
]);

const sources = z.array(sourceUrl).min(1, "Every fact needs a source URL");

const text = (max: number) => z.string().trim().min(1).max(max);

export const KINDS = [
  "origin",
  "debut",
  "fandom",
  "award",
  "release",
  "tour",
] as const;
/** Releases and tours already reach the page's timeline from the music and schedule data, so the text skips them. */
const IN_TIMELINE_ALREADY = new Set<string>(["release", "tour"]);

const aboutSchema = z.object({
  group: z.object({
    name: text(40),
    nameNative: text(40),
    debutDate: isoDay,
    debutSourceUrls: sources,
    label: text(60),
    parentLabel: text(60),
    labelSourceUrls: sources,
    memberCount: z.number().int().min(1).max(20),
    memberCountSourceUrls: sources,
    originShow: text(80),
    originShowSourceUrls: sources,
    nameMeaning: z.object({ text: text(600), sourceUrls: sources }).nullable(),
    fandom: z.object({
      name: text(40),
      nameNative: text(40).nullable(),
      pronunciation: text(40).nullable(),
      announcedOn: isoDay.nullable(),
      meaning: text(300).nullable(),
      nameSourceUrls: sources,
      nameNativeSourceUrls: z.array(sourceUrl),
      meaningSourceUrls: z.array(sourceUrl),
      /** No official source states a colour, so it must stay null: the importer never writes `fandom.color`. */
      color: z.null(),
      colorNote: z.string().max(400).optional(),
    }),
  }),
  page: z.object({
    slug: z.literal("about"),
    title: text(80),
    intro: z.array(text(800)).min(1),
    sections: z.array(
      z.object({
        heading: text(80),
        paragraphs: z.array(text(1200)).min(1),
        sourceUrls: sources,
      }),
    ),
  }),
  officialLinks: z
    .array(
      z.object({
        label: text(40),
        url: sourceUrl,
        verifiedVia: z.array(text(300)).min(1, "Say how the link was verified"),
      }),
    )
    .min(1)
    .max(12),
  timeline: z
    .array(
      z.object({
        date: milestoneDate,
        kind: z.enum(KINDS),
        title: text(120),
        summary: text(400),
        sourceUrls: sources,
      }),
    )
    .min(8)
    .max(15),
});

export type AboutContent = z.infer<typeof aboutSchema>;

/** "2024-03-25" -> "Mar 25, 2024"; "2023-09" -> "Sep 2023". */
export function formatMilestoneDate(date: string): string {
  const [year, month, day] = date.split("-");
  const m = MONTHS[Number(month) - 1];
  return day ? `${m} ${Number(day)}, ${year}` : `${m} ${year}`;
}

const sourceLinks = (urls: string[]) =>
  urls.map((u, i) => `[${i + 1}](${u})`).join(", ");

/** The Markdown body of the About page, built only from the JSON (every block ends with its sources). */
export function buildAboutBody(content: AboutContent): string {
  const out: string[] = [...content.page.intro];

  for (const s of content.page.sections) {
    out.push(
      `## ${s.heading}`,
      ...s.paragraphs,
      `Sources: ${sourceLinks(s.sourceUrls)}`,
    );
  }

  const milestones = [...content.timeline]
    .filter((t) => !IN_TIMELINE_ALREADY.has(t.kind))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (milestones.length > 0) {
    out.push(
      "## Milestones",
      "Releases and tours are on the timeline below, from the Music and Schedule pages.",
      milestones
        .map(
          (t) =>
            `- **${formatMilestoneDate(t.date)}**: ${t.title}. ${t.summary} (${sourceLinks(t.sourceUrls)})`,
        )
        .join("\n"),
    );
  }
  return out.join("\n\n") + "\n";
}

/** The `social_links` setting: the verified official links, in the order of the file. */
export function buildSocialLinks(content: AboutContent) {
  return SETTING_SCHEMAS.social_links.parse(
    content.officialLinks.map((l) => ({ label: l.label, url: l.url })),
  );
}

async function readSetting(db: ContentDb, key: string): Promise<unknown> {
  const [row] = await db
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.key, key))
    .limit(1);
  return row?.value;
}

/** Inserts or updates one settings row; reports what happened. */
async function writeSetting(
  db: ContentDb,
  key: string,
  next: unknown,
  current: unknown,
): Promise<"created" | "updated" | "same"> {
  if (current === undefined) {
    await db.insert(siteSettings).values({ key, value: next });
    return "created";
  }
  if (isDeepStrictEqual(current, next)) return "same";
  await db
    .update(siteSettings)
    .set({ value: next })
    .where(eq(siteSettings.key, key));
  return "updated";
}

export async function importAbout(db: ContentDb): Promise<ImportResult> {
  const content = await readContent("about", aboutSchema);
  if (!content) return { created: 0, updated: 0 };
  const { group } = content;

  const result: ImportResult = { created: 0, updated: 0 };
  const count = (r: "created" | "updated" | "same") => {
    if (r !== "same") result[r] += 1;
  };

  await db.transaction(async (tx) => {
    // The page. A new row is a draft; an existing row keeps its status.
    const bodyMd = buildAboutBody(content);
    const [page] = await tx
      .select({ id: pages.id, title: pages.title, bodyMd: pages.bodyMd })
      .from(pages)
      .where(eq(pages.slug, content.page.slug))
      .limit(1);
    if (!page) {
      await tx.insert(pages).values({
        slug: content.page.slug,
        title: content.page.title,
        bodyMd,
        status: "draft",
      });
      result.created += 1;
    } else if (page.title !== content.page.title || page.bodyMd !== bodyMd) {
      await tx
        .update(pages)
        .set({ title: content.page.title, bodyMd })
        .where(eq(pages.id, page.id));
      result.updated += 1;
    }

    // Official links.
    const links = buildSocialLinks(content);
    count(
      await writeSetting(
        tx,
        "social_links",
        links,
        await readSetting(tx, "social_links"),
      ),
    );

    // Fandom: merge into the stored value so `color` (and any editor change) is kept. A missing or invalid row
    // starts from the site defaults, which already carry the colour the site uses.
    const stored = await readSetting(tx, "fandom");
    const base = SETTING_SCHEMAS.fandom.safeParse(stored);
    const current = base.success ? base.data : SETTING_DEFAULTS.fandom;
    const merged = {
      ...current,
      name: group.fandom.name,
      debut_date: group.debutDate,
    };
    if (group.fandom.nameNative) merged.name_native = group.fandom.nameNative;
    const next = SETTING_SCHEMAS.fandom.parse(merged);
    count(await writeSetting(tx, "fandom", next, stored));
  });

  return result;
}
