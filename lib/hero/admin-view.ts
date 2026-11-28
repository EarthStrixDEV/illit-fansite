// Types and pure helpers shared by the admin Hero slides API and screen.
import { formatKstAndBangkok } from "@/lib/time";

/** Hero slides are published or not; a slide has no "archived" step. */
export const HERO_STATUSES = ["draft", "published"] as const;
export type HeroStatus = (typeof HERO_STATUSES)[number];

/** How many slides the home page carousel may have. More makes the carousel tedious to page through. */
export const MAX_SLIDES = 8;

export const HEADLINE_MAX = 120;
export const SUBLINE_MAX = 240;
export const CTA_LABEL_MAX = 40;
export const CTA_URL_MAX = 2000;

/** A slide as the admin API returns it (JSON-safe), with the facts about its image the editor needs. */
export type AdminSlide = {
  id: string;
  imageId: string;
  imageUrl: string;
  imageAlt: string | null;
  imageCredit: string;
  /** "own" | "licensed" | "press" | "todo". A 'todo' image is hidden on the live site. */
  imageLicense: string;
  headline: string | null;
  subline: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  /** ISO instants; null means no limit on that side. */
  showFrom: string | null;
  showUntil: string | null;
  sortOrder: number;
  status: HeroStatus;
};

export type AdminSlideList = { items: AdminSlide[] };

/** The text and time fields of a slide, blank as null. */
export type SlideFields = {
  headline: string | null;
  subline: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  showFrom: string | null;
  showUntil: string | null;
};

/** What the editor sends. */
export type HeroBody = SlideFields & { imageId: string; status: HeroStatus };

export type SlideIssue = { field: keyof SlideFields; message: string };

// ---------------------------------------------------------------- state

export type SlideState = "draft" | "live" | "scheduled" | "expired";

export const STATE_LABEL: Record<SlideState, string> = {
  draft: "Draft",
  live: "Live",
  scheduled: "Scheduled",
  expired: "Expired",
};

export const STATE_TONE: Record<SlideState, "ok" | "warn" | "neutral" | "acc"> =
  { draft: "warn", live: "ok", scheduled: "acc", expired: "neutral" };

/**
 * What visitors get right now. Same rule as the public home query: published, and
 * `show_from <= now < show_until`, where a missing side has no limit.
 */
export function slideState(
  slide: Pick<AdminSlide, "status" | "showFrom" | "showUntil">,
  now: Date = new Date(),
): SlideState {
  if (slide.status !== "published") return "draft";
  const t = now.getTime();
  if (slide.showFrom && t < Date.parse(slide.showFrom)) return "scheduled";
  if (slide.showUntil && t >= Date.parse(slide.showUntil)) return "expired";
  return "live";
}

/**
 * Something that keeps a published slide from showing as the editor expects, or null: the image lost its
 * license (the live site hides it) or has no alt text.
 */
export function slideWarning(
  slide: Pick<AdminSlide, "status" | "imageLicense" | "imageAlt">,
): string | null {
  if (slide.status !== "published") return null;
  if (slide.imageLicense === "todo") return "Image hidden: no license";
  if (!slide.imageAlt?.trim()) return "Image has no alt text";
  return null;
}

/** "Always", "From …", "Until …" or "… → …", each time in Seoul and Bangkok. */
export function windowLabel(
  slide: Pick<AdminSlide, "showFrom" | "showUntil">,
): string {
  const from = slide.showFrom ? formatKstAndBangkok(slide.showFrom).label : "";
  const until = slide.showUntil
    ? formatKstAndBangkok(slide.showUntil).label
    : "";
  if (from && until) return `${from} → ${until}`;
  if (from) return `From ${from}`;
  if (until) return `Until ${until}`;
  return "Always";
}

// ---------------------------------------------------------------- rules

export const CTA_URL_MESSAGE =
  "Use a path on this site like /music, or a link starting with http:// or https://";

/** Null when `url` (already trimmed, not blank) is a same-site path or an http(s) link. */
export function ctaUrlProblem(url: string): string | null {
  if (url.length > CTA_URL_MAX) return "Link is too long";
  // Whitespace, control characters and backslashes let a browser read "/\host" or "/\t/host" as "//host".
  if (/[\u0000-\u001f\u007f\s\\]/.test(url))
    return "The link can’t contain spaces or backslashes";
  if (url.startsWith("//"))
    return "Start the path with a single /, or use a full https:// link";
  if (url.startsWith("/")) return null;
  if (!/^https?:\/\//i.test(url)) return CTA_URL_MESSAGE;
  try {
    return new URL(url).hostname === "" ? CTA_URL_MESSAGE : null;
  } catch {
    return CTA_URL_MESSAGE;
  }
}

/**
 * Every problem in the fields that are present. A field left out (`undefined`, as in a PATCH) is not checked,
 * and a rule that needs two fields runs only when both are present.
 */
export function slideIssues(f: Partial<SlideFields>): SlideIssue[] {
  const issues: SlideIssue[] = [];
  const add = (field: keyof SlideFields, message: string) =>
    issues.push({ field, message });

  if (f.headline && f.headline.length > HEADLINE_MAX)
    add("headline", `Headline is longer than ${HEADLINE_MAX} characters`);
  if (f.subline && f.subline.length > SUBLINE_MAX)
    add("subline", `Subline is longer than ${SUBLINE_MAX} characters`);
  if (f.ctaLabel && f.ctaLabel.length > CTA_LABEL_MAX)
    add("ctaLabel", `Button text is longer than ${CTA_LABEL_MAX} characters`);
  if (f.ctaUrl) {
    const problem = ctaUrlProblem(f.ctaUrl);
    if (problem) add("ctaUrl", problem);
  }
  if (f.ctaLabel !== undefined && f.ctaUrl !== undefined) {
    if (f.ctaLabel && !f.ctaUrl)
      add("ctaUrl", "Add the link the button opens, or clear the button text");
    if (f.ctaUrl && !f.ctaLabel)
      add("ctaLabel", "Add the button text, or clear the link");
  }
  if (
    f.showFrom &&
    f.showUntil &&
    Date.parse(f.showUntil) <= Date.parse(f.showFrom)
  )
    add("showUntil", "Show until must be after show from");
  return issues;
}

/** The image facts the rules below look at. The editor does not know the file type: its picker lists images only. */
export type SlideImage = {
  mimeType?: string;
  license: string;
  alt: string | null;
};

/**
 * Why this media file cannot be the image of a slide with this status, or null.
 * A 'todo' license is hidden on the live site, and a published slide needs alt text (credit is never blank: the
 * database requires it).
 */
export function imageProblem(
  image: SlideImage,
  status: HeroStatus,
): string | null {
  if (image.mimeType !== undefined && !image.mimeType.startsWith("image/"))
    return "That file is not an image. Pick a photo or a graphic.";
  if (image.license === "todo")
    return "That image has no license yet. Set its license on the Media page, or pick another.";
  if (status === "published" && !image.alt?.trim())
    return "That image has no alt text yet. Add it on the Media page before publishing, or save the slide as a draft.";
  return null;
}
