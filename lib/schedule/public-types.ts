import type { EventType } from "./types";

/**
 * One published tour stop or event, as the public page gets it. Everything is JSON-safe (the read is cached as JSON):
 * times are ISO strings in UTC, never Date objects.
 */
export type ScheduleEvent = {
  id: string;
  title: string;
  eventType: EventType;
  city: string | null;
  venue: string | null;
  /** Only an http(s) link; a stored `javascript:` URL comes back as null. */
  ticketUrl: string | null;
  sourceUrl: string | null;
  isCancelled: boolean;
  /** Every show date, earliest first. Never empty: an event with no show rows has one show at its start time. */
  shows: string[];
  /**
   * True when only the day is known. Each entry of `shows` is then a placeholder instant that must never be
   * shown as a time (and never counted down to): pages show the date only, in `timeZone`.
   */
  timeUnknown: boolean;
  /** The venue's IANA zone. It decides which calendar day a time-unknown show falls on. */
  timeZone: string;
};
