// The editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import type { PickedImage } from "@/components/admin/members/draft";
import type { MemberStatus } from "@/lib/members/admin-view";
import { isHttpUrl, LINK_MESSAGE, TIME_RE } from "@/lib/schedule/admin-schema";
import type { AdminEvent } from "@/lib/schedule/admin-view";
import type { EventType } from "@/lib/schedule/types";
import { zonedToUtc } from "@/lib/time";

export type { PickedImage };

export type DateRow = {
  /** Only for React keys; never sent. */
  key: string;
  /** `YYYY-MM-DD`, or "" for a row that is not filled in yet. */
  value: string;
};

export type EventDraft = {
  title: string;
  eventType: EventType;
  city: string;
  venue: string;
  country: string;
  dates: DateRow[];
  startTime: string;
  /** "Start time not known yet": the time input is disabled and no start time is sent. */
  timeUnknown: boolean;
  timezone: string;
  ticketUrl: string;
  sourceUrl: string;
  poster: PickedImage | null;
  isCancelled: boolean;
  status: MemberStatus;
};

/** What POST and PATCH take. */
export type EventBody = {
  title: string;
  eventType: EventType;
  city: string;
  venue: string;
  country: string;
  showDates: string[];
  /** Left out while `timeUnknown`. Sending one clears the flag on the server. */
  startTime?: string;
  timeUnknown: boolean;
  timezone: string;
  ticketUrl: string;
  sourceUrl: string;
  posterId: string | null;
  isCancelled: boolean;
  status: MemberStatus;
};

let dateSeq = 0;
export const newDateRow = (value = ""): DateRow => ({
  key: `date-${(dateSeq += 1)}`,
  value,
});

export function emptyDraft(): EventDraft {
  return {
    title: "",
    eventType: "concert",
    city: "",
    venue: "",
    country: "",
    dates: [newDateRow()],
    startTime: "",
    timeUnknown: false,
    timezone: "Asia/Seoul",
    ticketUrl: "",
    sourceUrl: "",
    poster: null,
    isCancelled: false,
    status: "draft",
  };
}

export function toDraft(e: AdminEvent): EventDraft {
  return {
    title: e.title,
    eventType: e.eventType,
    city: e.city,
    venue: e.venue,
    country: e.country ?? "",
    dates: e.showDates.length
      ? e.showDates.map((d) => newDateRow(d))
      : [newDateRow()],
    startTime: e.startTime,
    timeUnknown: e.timeUnknown,
    timezone: e.timezone,
    ticketUrl: e.ticketUrl ?? "",
    sourceUrl: e.sourceUrl ?? "",
    poster:
      e.posterId && e.posterUrl ? { id: e.posterId, url: e.posterUrl } : null,
    isCancelled: e.isCancelled,
    status: e.status,
  };
}

/** The filled-in dates, earliest first. Rows left blank are not shown dates. */
export const filledDates = (d: EventDraft) =>
  d.dates
    .map((r) => r.value.trim())
    .filter(Boolean)
    .sort();

/** The request body for a draft. Blank date rows are dropped, so adding an empty row is not a change. */
export function toBody(d: EventDraft): EventBody {
  return {
    title: d.title.trim(),
    eventType: d.eventType,
    city: d.city.trim(),
    venue: d.venue.trim(),
    country: d.country.trim(),
    showDates: filledDates(d),
    // With "not known yet" no time is sent, so a time left in the (disabled) input cannot reach the server.
    startTime: d.timeUnknown ? undefined : d.startTime.trim(),
    timeUnknown: d.timeUnknown,
    timezone: d.timezone,
    ticketUrl: d.ticketUrl.trim(),
    sourceUrl: d.sourceUrl.trim(),
    posterId: d.poster?.id ?? null,
    isCancelled: d.isCancelled,
    status: d.status,
  };
}

export const isDirty = (draft: EventDraft, baseline: EventDraft) =>
  JSON.stringify(toBody(draft)) !== JSON.stringify(toBody(baseline));

export type DraftErrors = {
  ticketUrl?: string;
  sourceUrl?: string;
  /** By date row key. */
  dates: Record<string, string>;
  startTime?: string;
  /** Any error at all. */
  any: boolean;
};

/** What the notice lists as "Still needed", in form order. */
export type Missing = string[];

/**
 * The first show's instant, or null while the date or time is missing or the time does not exist there.
 * Always null for "start time not known yet": there is no time to preview.
 */
export function firstShow(d: EventDraft): Date | null {
  const first = filledDates(d)[0];
  const time = d.startTime.trim();
  if (d.timeUnknown || !first || !TIME_RE.test(time)) return null;
  try {
    return zonedToUtc(first, time, d.timezone);
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return null;
  }
}

/**
 * The same rules the API enforces (lib/schedule/admin-schema.ts), so the editor says what is wrong before
 * saving. `missing` is what is not filled in (or not a web link, for the source); `errors` is what is filled
 * in but wrong. Save needs both to be empty.
 */
export function validate(d: EventDraft): {
  missing: Missing;
  errors: DraftErrors;
} {
  const errors: DraftErrors = { dates: {}, any: false };
  const missing: Missing = [];

  if (!d.title.trim()) missing.push("event name");
  if (!d.city.trim()) missing.push("city");
  if (!d.venue.trim()) missing.push("venue");

  const seen = new Set<string>();
  for (const row of d.dates) {
    const value = row.value.trim();
    if (!value) continue;
    if (seen.has(value)) errors.dates[row.key] = "Already listed";
    seen.add(value);
  }
  if (seen.size === 0) missing.push("a show date");

  // "Start time not known yet" needs no time, so nothing about the time is checked.
  if (!d.timeUnknown) {
    if (!d.startTime.trim()) missing.push("start time");
    else if (!TIME_RE.test(d.startTime.trim()))
      errors.startTime = "Use a 24-hour time like 18:00";
    else {
      // A skipped hour can hit any date of the run, not only the first, so check them all.
      for (const day of filledDates(d)) {
        try {
          zonedToUtc(day, d.startTime.trim(), d.timezone);
        } catch (e) {
          if (!(e instanceof RangeError)) throw e;
          errors.startTime = `${day} ${d.startTime.trim()} does not exist in ${d.timezone} (the clocks skip that hour). Pick another start time.`;
          break;
        }
      }
    }
  }

  if (!d.sourceUrl.trim()) missing.push("official source link");
  else if (!isHttpUrl(d.sourceUrl.trim())) errors.sourceUrl = LINK_MESSAGE;

  if (d.ticketUrl.trim() && !isHttpUrl(d.ticketUrl.trim()))
    errors.ticketUrl = LINK_MESSAGE;

  errors.any =
    !!(errors.ticketUrl || errors.sourceUrl || errors.startTime) ||
    Object.keys(errors.dates).length > 0;
  return { missing, errors };
}
