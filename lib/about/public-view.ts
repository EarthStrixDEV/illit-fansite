// Pure view helpers for /about: the merged timeline, the group info cards, and link icons.
// Calendar days of events are Korea (KST) days, like on /schedule (a time-unknown event uses its venue's date);
// a release date is a plain calendar date.
import { ALBUM_TYPE_LABEL } from "../music/types";
import { showDay } from "../schedule/public-view";
import { EVENT_TYPE_LABEL } from "../schedule/types";
import type { AboutEvent, AboutRelease } from "./public-types";

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]; // prettier-ignore

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

type Parts = { year: number; month: number; day: number };

function parseDay(dayKey: string): Parts | null {
  const m = DAY_KEY.exec(dayKey);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** "Mar 25, 2024" from "2024-03-25"; null when it is not a date. */
export function formatDay(dayKey: string): string | null {
  const p = parseDay(dayKey);
  return p ? `${MONTH_SHORT[p.month - 1]} ${p.day}, ${p.year}` : null;
}

/**
 * One day, or the span between two days (both ends included), with the year once at the end when it is shared:
 * "Jul 25, 2026" · "Jul 23–26, 2026" · "Jul 30 – Aug 2, 2026" · "Dec 30, 2025 – Jan 2, 2026".
 */
export function dayRangeLabel(first: string, last: string): string {
  const a = parseDay(first);
  const b = parseDay(last);
  if (!a || !b) return first;
  if (first === last) return formatDay(first) ?? first;
  const from = `${MONTH_SHORT[a.month - 1]} ${a.day}`;
  if (a.year !== b.year) return `${formatDay(first)} – ${formatDay(last)}`;
  if (a.month === b.month) {
    return `${from}–${b.day}, ${b.year}`;
  }
  return `${from} – ${MONTH_SHORT[b.month - 1]} ${b.day}, ${b.year}`;
}

// ---------- Timeline ----------

export type TimelineLink = { label: string; href: string; external: boolean };

export type TimelineItem = {
  key: string;
  kind: "release" | "event";
  /** The first day (`YYYY-MM-DD`): what the list is sorted by. */
  day: string;
  /** Last day of a multi-day event, equal to `day` otherwise. */
  endDay: string;
  /** "Mar 25, 2024" or "Jul 23–26, 2026". */
  when: string;
  title: string;
  detail: string | null;
  links: TimelineLink[];
};

function releaseItem(r: AboutRelease): TimelineItem | null {
  if (!parseDay(r.releaseDate)) return null;
  const type = ALBUM_TYPE_LABEL[r.albumType];
  return {
    key: `release:${r.slug}`,
    kind: "release",
    day: r.releaseDate,
    endDay: r.releaseDate,
    when: dayRangeLabel(r.releaseDate, r.releaseDate),
    title: r.title,
    detail: r.leadTrack ? `${type} · Lead track “${r.leadTrack}”` : type,
    links: [{ label: "Music page", href: "/music", external: false }],
  };
}

function eventItem(e: AboutEvent): TimelineItem | null {
  if (e.shows.length === 0) return null;
  const days = e.shows.map((s) => showDay(e, s)).sort();
  const day = days[0];
  const endDay = days[days.length - 1];
  const links: TimelineLink[] = [
    { label: "Schedule page", href: "/schedule", external: false },
  ];
  if (e.sourceUrl)
    links.push({ label: "Source", href: e.sourceUrl, external: true });
  const type = EVENT_TYPE_LABEL[e.eventType];
  return {
    key: `event:${e.id}`,
    kind: "event",
    day,
    endDay,
    when: dayRangeLabel(day, endDay),
    title: e.title,
    detail: e.city ? `${type} · ${e.city}` : type,
    links,
  };
}

const kindRank = (i: TimelineItem) => (i.kind === "release" ? 0 : 1);

/**
 * Releases and event stops merged into one list, oldest first. An item with no usable date is left out.
 * On the same day a release comes before an event, then by title, so the order never jumps between renders.
 */
export function buildTimeline(
  releases: AboutRelease[],
  events: AboutEvent[],
): TimelineItem[] {
  const items = [...releases.map(releaseItem), ...events.map(eventItem)].filter(
    (i): i is TimelineItem => i !== null,
  );
  return items.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      kindRank(a) - kindRank(b) ||
      a.title.localeCompare(b.title) ||
      a.key.localeCompare(b.key),
  );
}

// ---------- Group info ----------

export type InfoCard = {
  key: "debut" | "fandom" | "members" | "latest";
  label: string;
  value: string;
  sub: string | null;
};

/**
 * The cards of the "Group info" section. A card is only made when its data exists: no members published means
 * no members card, no release released yet means no latest-release card. `today` is a Korea day (`YYYY-MM-DD`).
 */
export function groupInfoCards(input: {
  fandom: { name: string; name_native?: string; debut_date: string };
  memberCount: number;
  releases: AboutRelease[];
  today: string;
}): InfoCard[] {
  const cards: InfoCard[] = [];
  const debut = formatDay(input.fandom.debut_date);
  if (debut)
    cards.push({ key: "debut", label: "Debut", value: debut, sub: null });
  cards.push({
    key: "fandom",
    label: "Fandom",
    value: input.fandom.name,
    sub: input.fandom.name_native?.trim() || null,
  });
  if (input.memberCount > 0)
    cards.push({
      key: "members",
      label: "Members",
      value: String(input.memberCount),
      sub: null,
    });

  // Dated by release_date; a release dated after today has not come out yet.
  const latest = input.releases
    .filter((r) => parseDay(r.releaseDate) && r.releaseDate <= input.today)
    .sort(
      (a, b) =>
        a.releaseDate.localeCompare(b.releaseDate) ||
        a.title.localeCompare(b.title),
    )
    .at(-1);
  if (latest)
    cards.push({
      key: "latest",
      label: "Latest release",
      value: latest.title,
      sub: `${formatDay(latest.releaseDate)} · ${ALBUM_TYPE_LABEL[latest.albumType]}`,
    });
  return cards;
}

// ---------- Official links ----------

export type SocialIconKey =
  "instagram" | "x" | "youtube" | "spotify" | "weverse" | "link";

const ICON_HOSTS: [SocialIconKey, string[]][] = [
  ["instagram", ["instagram.com"]],
  ["x", ["x.com", "twitter.com"]],
  ["youtube", ["youtube.com", "youtu.be"]],
  ["spotify", ["spotify.com"]],
  ["weverse", ["weverse.io"]],
];

/** "www.instagram.com" → "instagram.com"; empty when the value is not a URL. */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Which brand icon a link gets, by its host (subdomains count). Anything unknown gets the generic link icon. */
export function socialIconKey(url: string): SocialIconKey {
  const host = linkHost(url);
  const hit = ICON_HOSTS.find(([, hosts]) =>
    hosts.some((h) => host === h || host.endsWith(`.${h}`)),
  );
  return hit ? hit[0] : "link";
}

// ---------- Hero ----------

/** The last word of a title, which the hero highlights; `lead` keeps the space after the earlier words. */
export function splitTitle(title: string): { lead: string; last: string } {
  const t = title.trim();
  const i = t.lastIndexOf(" ");
  return i === -1
    ? { lead: "", last: t }
    : { lead: t.slice(0, i + 1), last: t.slice(i + 1) };
}
