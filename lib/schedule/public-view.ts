// Pure view helpers for /schedule. Everything works on ISO strings, so the same code runs on the server and in the browser.
// Calendar days are always Korea (KST) days: the site shows Korea first, and one show must land on one day for everyone.
import {
  dayKeyInZone,
  formatInZone,
  isValidTimeZone,
  BANGKOK,
  KST,
} from "../time";
import type { ScheduleEvent } from "./public-types";
import {
  EVENT_TYPE_LABEL,
  EVENT_TYPES,
  eventPhase,
  SHOW_LENGTH_MS,
  type EventType,
} from "./types";

export type ScheduleViewMode = "list" | "calendar";
export type WhenFilter = "all" | "upcoming" | "past";
export type TypeFilter = "all" | EventType;

export const WHEN_OPTIONS: { value: WhenFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]; // prettier-ignore
const MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]; // prettier-ignore
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Calendar column headings, Sunday first like the artboard. */
export const WEEKDAYS = [
  { short: "Sun", long: "Sunday" },
  { short: "Mon", long: "Monday" },
  { short: "Tue", long: "Tuesday" },
  { short: "Wed", long: "Wednesday" },
  { short: "Thu", long: "Thursday" },
  { short: "Fri", long: "Friday" },
  { short: "Sat", long: "Saturday" },
] as const;

const ms = (iso: string) => new Date(iso).getTime();
const firstShowMs = (e: ScheduleEvent) => Math.min(...e.shows.map(ms));

/** Earliest first, then by title so equal dates keep a stable order. */
function byFirstShow(a: ScheduleEvent, b: ScheduleEvent): number {
  return firstShowMs(a) - firstShowMs(b) || a.title.localeCompare(b.title);
}

/**
 * The calendar day of one show, as `YYYY-MM-DD`. A timed show lands on its Korea day, so one show is on one day for
 * everyone. A time-unknown event only knows the venue's date, so its day is read in the venue's zone (its placeholder
 * instant could fall on another Korea day).
 */
export function showDay(
  event: Pick<ScheduleEvent, "timeUnknown" | "timeZone">,
  show: string,
): string {
  return dayKeyInZone(show, event.timeUnknown ? event.timeZone : KST);
}

/** The distinct calendar days an event plays on (see `showDay`), as `YYYY-MM-DD`, earliest first. */
export function eventDays(event: ScheduleEvent): string[] {
  return [...new Set(event.shows.map((s) => showDay(event, s)))].sort();
}

/** "Sat, Jul 25": the date of a time-unknown show at the venue. Never carries a time. */
export function showDateLabel(
  event: Pick<ScheduleEvent, "timeZone">,
  show: string,
): string {
  return formatInZone(show, event.timeZone, "date");
}

/** The note shown in place of a time. */
export const TIME_UNKNOWN_NOTE = "Time to be announced";

const monthIndex = (key: string) => Number(key.slice(5, 7)) - 1;
export const weekdayOf = (dayKey: string) =>
  new Date(`${dayKey}T12:00:00Z`).getUTCDay();

/** "July 2026" from "2026-07" or any day key in that month. */
export function monthLabel(key: string): string {
  return `${MONTH_LONG[monthIndex(key)]} ${key.slice(0, 4)}`;
}

/** "July 23" from "2026-07-23". */
export function dayLabel(dayKey: string): string {
  return `${MONTH_LONG[monthIndex(dayKey)]} ${Number(dayKey.slice(8, 10))}`;
}

// ---------- List ----------

export type DateBlock = {
  /** "Jul", or "Jul–Aug" when the stop runs across a month end. */
  month: string;
  /** "25", or the day range "23–26" (first to last show day). */
  day: string;
  /** Only for a one-day event; a range has no single weekday. */
  weekday: string | null;
};

/** The big date on an event card. The first and last show day give the range, even if some days in between have no show. */
export function dateBlock(event: ScheduleEvent): DateBlock {
  const days = eventDays(event);
  const first = days[0];
  const last = days[days.length - 1];
  const firstDay = Number(first.slice(8, 10));
  if (first === last) {
    return {
      month: MONTH_SHORT[monthIndex(first)],
      day: String(firstDay),
      weekday: WEEKDAY_SHORT[weekdayOf(first)],
    };
  }
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return {
    month: sameMonth
      ? MONTH_SHORT[monthIndex(first)]
      : `${MONTH_SHORT[monthIndex(first)]}–${MONTH_SHORT[monthIndex(last)]}`,
    day: `${firstDay}–${Number(last.slice(8, 10))}`,
    weekday: null,
  };
}

export type MonthGroup = {
  key: string;
  label: string;
  events: ScheduleEvent[];
};

/**
 * Events grouped by the Korea month of their first show. `asc` puts the soonest month and event first,
 * `desc` the latest (the artboard's "All" and "Past" order).
 */
export function groupByMonth(
  events: ScheduleEvent[],
  order: "asc" | "desc",
): MonthGroup[] {
  const sorted = [...events].sort(byFirstShow);
  if (order === "desc") sorted.reverse();
  const groups: MonthGroup[] = [];
  for (const event of sorted) {
    const key = eventDays(event)[0].slice(0, 7);
    let group = groups.find((g) => g.key === key);
    if (!group) {
      group = { key, label: monthLabel(key), events: [] };
      groups.push(group);
    }
    group.events.push(event);
  }
  return groups;
}

/**
 * Applies the When and Type filters. "Upcoming" and "Past" go by time only, so a cancelled event stays
 * visible under the one its dates fall in (the page strikes it through instead of hiding it).
 */
export function filterEvents(
  events: ScheduleEvent[],
  filter: { when: WhenFilter; type: TypeFilter },
  now: Date,
): ScheduleEvent[] {
  return events.filter((e) => {
    if (filter.type !== "all" && e.eventType !== filter.type) return false;
    if (filter.when === "all") return true;
    const over =
      eventPhase({ isCancelled: false, shows: e.shows }, now) === "past";
    return filter.when === "past" ? over : !over;
  });
}

/** The event types that exist in the data, in the site's fixed order. "All" is not included. */
export function typeOptions(
  events: ScheduleEvent[],
): { value: EventType; label: string }[] {
  return EVENT_TYPES.filter((t) => events.some((e) => e.eventType === t)).map(
    (value) => ({ value, label: EVENT_TYPE_LABEL[value] }),
  );
}

/**
 * The next show to count down to: the earliest show that has not started, among events that are still on
 * (not cancelled, not over). Null when there is none.
 * A time-unknown show has no real start, so it stays "next" until its day is over, and the page shows its date
 * with no countdown (a countdown would run to the placeholder time).
 */
export function nextUpcomingShow(
  events: ScheduleEvent[],
  now: Date,
): { event: ScheduleEvent; show: string } | null {
  let best: { event: ScheduleEvent; show: string } | null = null;
  for (const event of [...events].sort(byFirstShow)) {
    if (eventPhase(event, now) !== "upcoming") continue;
    for (const show of event.shows) {
      const over = event.timeUnknown
        ? ms(show) + SHOW_LENGTH_MS < now.getTime()
        : ms(show) < now.getTime();
      if (over) continue;
      if (!best || ms(show) < ms(best.show)) best = { event, show };
    }
  }
  return best;
}

/** "Your time" line for a visitor outside Korea and Thailand; null when the visitor already sees their own time. */
export function yourTimeLabel(iso: string, zone: string | null): string | null {
  if (!zone || zone === KST || zone === BANGKOK || !isValidTimeZone(zone))
    return null;
  return `${formatInZone(iso, zone)} · ${zone.replaceAll("_", " ")}`;
}

// ---------- Calendar ----------

export type CalendarDay = {
  /** `YYYY-MM-DD` (a Korea day). */
  key: string;
  day: number;
  inMonth: boolean;
  /** Events with a show on this day. Always empty for the greyed-out days of the neighbouring months. */
  events: ScheduleEvent[];
};

/** Weeks (Sunday first) of the month `YYYY-MM`, padded with the neighbouring months' days to full weeks. */
export function monthGrid(
  events: ScheduleEvent[],
  month: string,
): CalendarDay[][] {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1;
  const lead = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const length = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  const byDay = new Map<string, ScheduleEvent[]>();
  for (const event of [...events].sort(byFirstShow)) {
    for (const day of eventDays(event)) {
      byDay.set(day, [...(byDay.get(day) ?? []), event]);
    }
  }

  const cells: CalendarDay[] = [];
  for (let i = 0; i < Math.ceil((lead + length) / 7) * 7; i++) {
    const date = new Date(Date.UTC(y, m, 1 - lead + i));
    const key = date.toISOString().slice(0, 10);
    const inMonth = key.startsWith(month);
    cells.push({
      key,
      day: date.getUTCDate(),
      inMonth,
      events: inMonth ? (byDay.get(key) ?? []) : [],
    });
  }
  return Array.from({ length: cells.length / 7 }, (_, w) =>
    cells.slice(w * 7, w * 7 + 7),
  );
}

/** Moves a day key by whole days. */
export function shiftDay(dayKey: string, days: number): string {
  const d = new Date(`${dayKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The same day number in the previous or next month, or that month's last day when it is shorter (Jan 31 + 1 month = Feb 28). */
export function shiftMonth(dayKey: string, months: number): string {
  const y = Number(dayKey.slice(0, 4));
  const m = Number(dayKey.slice(5, 7)) - 1 + months;
  const length = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = Math.min(Number(dayKey.slice(8, 10)), length);
  return new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
}

/** Where the calendar opens: the day of the next show, else the last show day on record, else today (Korea). */
export function initialCalendarDay(events: ScheduleEvent[], now: Date): string {
  const next = nextUpcomingShow(events, now);
  if (next) return showDay(next.event, next.show);
  const days = events.flatMap(eventDays).sort();
  return days[days.length - 1] ?? dayKeyInZone(now, KST);
}
