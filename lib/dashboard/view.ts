import { TIME_UNKNOWN_NOTE } from "../schedule/public-view";
import { formatKstAndBangkok, formatInZone } from "../time";
import {
  DRAFT_ENTITIES,
  type ActivityItem,
  type DraftCounts,
  type UpcomingEvent,
} from "./types";

export const totalDrafts = (counts: DraftCounts): number =>
  DRAFT_ENTITIES.reduce((sum, e) => sum + counts[e.key], 0);

/** Only the kinds with something waiting, in the fixed display order. */
export function draftRows(counts: DraftCounts) {
  return DRAFT_ENTITIES.filter((e) => counts[e.key] > 0).map((e) => ({
    ...e,
    count: counts[e.key],
  }));
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", then a date. */
export function timeAgo(iso: string, now: Date): string {
  const seconds = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} d ago`;
  return formatInZone(iso, "Asia/Bangkok", "date");
}

const ENTITY_NAME: Record<string, string> = {
  members: "member",
  albums: "release",
  tracks: "track",
  photos: "photo",
  posts: "post",
  events: "event",
  city_spots: "city spot",
  hero_slides: "hero slide",
  pages: "page",
  site_settings: "setting",
};

const ACTION_VERB: Record<string, string> = {
  insert: "added",
  update: "updated",
  delete: "deleted",
};

/** The two halves of an activity line, so the screen can bold the actor. A change made with no signed-in user (a cron) reads "System". */
export function activityParts(item: ActivityItem): {
  who: string;
  what: string;
} {
  const who = item.actor?.trim() || "System";
  const verb = ACTION_VERB[item.action] ?? item.action;
  const what = ENTITY_NAME[item.entity] ?? item.entity;
  return {
    who,
    what: item.label ? `${verb} ${what} “${item.label}”` : `${verb} a ${what}`,
  };
}

/** "Mina updated post “Era recap”". */
export function activitySentence(item: ActivityItem): string {
  const { who, what } = activityParts(item);
  return `${who} ${what}`;
}

/** The marker colour for an activity row: green added, red deleted, grey edited. */
export const activityTone = (action: string): "ok" | "bad" | "muted" =>
  action === "insert" ? "ok" : action === "delete" ? "bad" : "muted";

/** The AI blog job runs daily at 02:00 UTC (09:00 Bangkok); see `vercel.json`. */
export const AI_RUN_HOUR_UTC = 2;

/** The next scheduled AI run strictly after `now`. */
export function nextAiRun(now: Date): Date {
  const next = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      AI_RUN_HOUR_UTC,
    ),
  );
  if (next.getTime() <= now.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

/** "Sunday, Nov 29, 2026" in Bangkok time, the site's working clock. */
export const todayLabel = (now: Date): string =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(now);

/** Where an editor can look at the thing a log row touched, when there is a screen for it. */
export function activityHref(entity: string): string | null {
  switch (entity) {
    case "members":
      return "/admin/members";
    case "albums":
    case "tracks":
      return "/admin/releases";
    case "posts":
      return "/admin/blog";
    case "events":
      return "/admin/schedule";
    case "photos":
      return "/admin/media";
    case "hero_slides":
    case "pages":
    case "site_settings":
      return "/admin/settings";
    default:
      return null;
  }
}

/**
 * Korea and Thailand time like the schedule screens; the event's own zone too when it is a third zone.
 * A time-unknown event gets its date at the venue and a note, never a time.
 */
export function eventWhen(event: UpcomingEvent): string {
  if (event.timeUnknown)
    return `${formatInZone(event.startsAt, event.timezone, "date")} · ${TIME_UNKNOWN_NOTE}`;
  const { label } = formatKstAndBangkok(event.startsAt);
  if (event.timezone === "Asia/Seoul" || event.timezone === "Asia/Bangkok")
    return label;
  return `${label} · ${formatInZone(event.startsAt, event.timezone, "time")} local`;
}

export type QuickLink = { href: string; label: string; adminOnly?: boolean };

export const QUICK_LINKS: readonly QuickLink[] = [
  { href: "/admin/blog", label: "Write a post" },
  { href: "/admin/schedule", label: "Add an event" },
  { href: "/admin/releases", label: "Add a release" },
  { href: "/admin/media", label: "Upload media" },
  { href: "/admin/settings", label: "Site settings", adminOnly: true },
  { href: "/", label: "View the site" },
];

export const quickLinksFor = (role: "editor" | "admin"): QuickLink[] =>
  QUICK_LINKS.filter((l) => !l.adminOnly || role === "admin");
