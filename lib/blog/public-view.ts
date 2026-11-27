// Pure helpers for the public /blog pages (safe to import in client components): URL state, the calendar, tag
// ordering, the gradient a post without a cover gets, and the labels the pages show.
import { formatDate } from "../members/public-view";
import type {
  BlogCalendar,
  BlogCalendarDay,
  BlogTagCount,
} from "./public-types";

/** The most posts one /api/blog request returns. */
export const BLOG_API_MAX_LIMIT = 24;
/** The longest search text the API and the board accept. */
export const BLOG_MAX_QUERY = 80;

/** Slugs are lowercase letters, digits and hyphens (the same shape `isKnownTag` accepts for `post:<slug>`). */
export const isBlogSlug = (value: string): boolean =>
  value.length <= 120 && /^[a-z0-9][a-z0-9-]*$/.test(value);

/** Search text as the API and the board use it: trimmed, single spaces, at most 80 characters; blank is null. */
export function cleanQuery(value: string | null | undefined): string | null {
  const text = (value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, BLOG_MAX_QUERY)
    .trim();
  return text === "" ? null : text;
}

// ---------- URL state ----------

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? "";

/** The tag a URL asks for. A tag that has no posts is ignored, so a stale link still shows the page. */
export function tagFromParams(
  params: RawParams,
  tags: Pick<BlogTagCount, "slug">[],
): string | null {
  const tag = first(params.tag);
  return tags.some((t) => t.slug === tag) ? tag : null;
}

/** The query string for a tag filter; "all" leaves it out to keep links short. */
export const tagToSearch = (tag: string | null): string =>
  tag ? `?${new URLSearchParams({ tag })}` : "";

// ---------- Tags ----------

/** Most-used tags first (ties by name), at most `limit`. */
export function popularTags(tags: BlogTagCount[], limit = 6): BlogTagCount[] {
  return [...tags]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

// ---------- Cover fallback ----------

// The artboard's cover gradients, used when a post has no cover so a card never looks empty.
const GRADIENTS = [
  "linear-gradient(135deg,#FF8CC0,#4D7CFF)",
  "linear-gradient(135deg,#FFE66D,#8BE8D4)",
  "linear-gradient(135deg,#B8C8FF,#FF4F9A)",
  "linear-gradient(135deg,#FF8CC0,#FF4F9A 55%,#4D7CFF)",
  "linear-gradient(135deg,#FFD9A8,#E0C4FF)",
  "linear-gradient(135deg,#A8EBD9,#B8C8FF)",
  "linear-gradient(135deg,#1E1B3A,#4D7CFF)",
  "linear-gradient(135deg,#FFE66D,#FF8CC0)",
  "linear-gradient(135deg,#1E1B3A,#FF4F9A)",
] as const;

/** The same post always gets the same gradient. */
export function blogGradient(slug: string): string {
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return GRADIENTS[hash % GRADIENTS.length];
}

// ---------- Labels ----------

/** `2026-10-18T06:00:00.000000Z` -> `Oct 18, 2026` (the UTC date). */
export const postDate = (iso: string): string => formatDate(iso) ?? "";

export const readLabel = (minutes: number): string => `${minutes} min read`;

/** "Oct 18, 2026 · 5 min read" */
export const metaLine = (publishedAt: string, minutes: number): string =>
  [postDate(publishedAt), readLabel(minutes)].filter(Boolean).join(" · ");

/** The label the AI note and the badge use on every AI post. */
export const AI_LABEL = "Written by AI · fan content, not official";

// ---------- Calendar ----------

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `YYYY-MM` of the date `now` falls on in UTC. */
export const monthOf = (now: Date): string => now.toISOString().slice(0, 7);

/** `YYYY-MM-DD` of `now` in UTC. */
export const dayOf = (now: Date): string => now.toISOString().slice(0, 10);

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const isMonth = (value: string): boolean => MONTH.test(value);

/** `2026-10` -> `October 2026`; anything else comes back unchanged. */
export function monthLabel(month: string): string {
  const m = MONTH.exec(month);
  return m ? `${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}` : month;
}

/** First and last instant of a `YYYY-MM` month in UTC, as ISO strings (end exclusive), or null for a bad month. */
export function monthRange(
  month: string,
): { start: string; end: string } | null {
  const m = MONTH.exec(month);
  if (!m) return null;
  const year = Number(m[1]);
  const index = Number(m[2]) - 1;
  return {
    start: new Date(Date.UTC(year, index, 1)).toISOString(),
    end: new Date(Date.UTC(year, index + 1, 1)).toISOString(),
  };
}

export type CalendarCell = {
  /** Day of the month, or null for the blanks before the 1st and after the last day. */
  day: number | null;
  /** The post that day (the newest one), or null. */
  post: BlogCalendarDay | null;
  /** True for the day equal to `todayIso`. */
  today: boolean;
};

/** The month grid, Sunday first, padded with blanks to whole weeks. A bad month gives no cells. */
export function calendarCells(
  calendar: BlogCalendar,
  todayIso: string,
): CalendarCell[] {
  const m = MONTH.exec(calendar.month);
  if (!m) return [];
  const year = Number(m[1]);
  const index = Number(m[2]) - 1;
  const lead = new Date(Date.UTC(year, index, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const byDate = new Map(calendar.days.map((d) => [d.date, d]));
  const cells: CalendarCell[] = Array.from({ length: lead }, () => ({
    day: null,
    post: null,
    today: false,
  }));
  for (let day = 1; day <= length; day++) {
    const date = `${calendar.month}-${String(day).padStart(2, "0")}`;
    cells.push({
      day,
      post: byDate.get(date) ?? null,
      today: date === todayIso,
    });
  }
  while (cells.length % 7 !== 0)
    cells.push({ day: null, post: null, today: false });
  return cells;
}
