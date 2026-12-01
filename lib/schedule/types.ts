/** Event types. The same list is the CHECK constraint on `events.event_type` in drizzle/0001_base.sql. */
export const EVENT_TYPES = [
  "concert",
  "fanmeet",
  "broadcast",
  "festival",
  "showcase",
  "release",
  "other",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  concert: "Concert",
  fanmeet: "Fan Meeting",
  broadcast: "Music Show",
  festival: "Festival",
  showcase: "Showcase",
  release: "Release",
  other: "Other",
};

/** Venue time zones the admin form offers (IANA names). */
export const VENUE_TIMEZONES = [
  "Asia/Seoul",
  "Asia/Tokyo",
  "Asia/Bangkok",
  "Asia/Jakarta",
  "Asia/Hong_Kong",
  "America/New_York",
  "America/Los_Angeles",
  "America/Mexico_City",
  "Europe/London",
] as const;

/**
 * The start time stored for an event that only has a day (`events.time_unknown`). It is a placeholder for sorting
 * and for telling past from upcoming, never shown. With `SHOW_LENGTH_MS` it keeps the event "upcoming" until the
 * end of that day at the venue.
 */
export const UNKNOWN_TIME_PLACEHOLDER = "18:00";

export type EventPhase = "upcoming" | "past" | "cancelled";

/** A show counts as still on for this long after it starts, so the page does not call tonight's concert "past" at curtain up. */
export const SHOW_LENGTH_MS = 6 * 60 * 60 * 1000;

/** Cancelled wins; otherwise upcoming until the last show is over. An event with no shows yet is upcoming. */
export function eventPhase(
  event: { isCancelled: boolean; shows: (Date | string)[] },
  now: Date = new Date(),
): EventPhase {
  if (event.isCancelled) return "cancelled";
  if (event.shows.length === 0) return "upcoming";
  const last = Math.max(...event.shows.map((s) => new Date(s).getTime()));
  return last + SHOW_LENGTH_MS >= now.getTime() ? "upcoming" : "past";
}
