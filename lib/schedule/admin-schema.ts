// Input rules for the admin Schedule API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { MEMBER_STATUSES } from "@/lib/members/admin-view";
import { isValidTimeZone, zonedToUtc } from "@/lib/time";
import { EVENT_TYPES } from "./types";

const required = (what: string, max: number) =>
  z
    .string({ error: `${what} is required` })
    .trim()
    .min(1, `${what} is required`)
    .max(max, `${what} is too long`);

/** Optional text: blank becomes null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Too long")
    .transform((v) => (v === "" ? null : v))
    .nullable();

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname !== ""
    );
  } catch {
    return false;
  }
}

export const LINK_MESSAGE = "Use a link starting with http:// or https://";

/** A web link, or blank (saved as null). */
const optionalLink = z
  .string()
  .trim()
  .max(2000, "Too long")
  .refine((v) => v === "" || isHttpUrl(v), LINK_MESSAGE)
  .transform((v) => (v === "" ? null : v))
  .nullable();

const sourceUrl = z
  .string({ error: "Official source link is required" })
  .trim()
  .min(1, "Official source link is required")
  .max(2000, "Too long")
  .refine(isHttpUrl, LINK_MESSAGE);

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const eventFields = {
  title: required("Event name", 200),
  eventType: z.enum(EVENT_TYPES),
  city: required("City", 120),
  venue: required("Venue", 200),
  country: optionalText(120),
  /** Wall-clock days at the venue, in any order. The saved show instants come from these. */
  showDates: z
    .array(z.iso.date("Use a valid date (YYYY-MM-DD)"))
    .min(1, "Add at least one show date")
    .max(60, "Too many show dates")
    .refine((a) => new Set(a).size === a.length, "A show date appears twice"),
  /** Wall-clock start time at the venue, shared by every show date. */
  startTime: z.string().regex(TIME_RE, "Use a 24-hour time like 18:00"),
  timezone: z
    .string({ error: "Venue timezone is required" })
    .refine(isValidTimeZone, "Unknown time zone"),
  ticketUrl: optionalLink,
  sourceUrl,
  posterId: z.uuid().nullable(),
  isCancelled: z.boolean(),
  status: z.enum(MEMBER_STATUSES),
};

type ShowFields = { showDates: string[]; startTime: string; timezone: string };

/**
 * The UTC instant of every show, earliest first. A wall-clock time that does not exist in the zone (the
 * hour skipped when clocks go forward) is reported on `startTime` instead of throwing.
 */
function showInstants(
  { showDates, startTime, timezone }: ShowFields,
  ctx: z.RefinementCtx,
): Date[] {
  const instants: Date[] = [];
  for (const date of [...showDates].sort()) {
    try {
      instants.push(zonedToUtc(date, startTime, timezone));
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      ctx.addIssue({
        code: "custom",
        path: ["startTime"],
        message: `${date} ${startTime} does not exist in ${timezone} (the clocks skip that hour). Pick another start time.`,
      });
      return z.NEVER;
    }
  }
  return instants;
}

/**
 * POST body. Everything the form has is needed except country, ticket link, poster, cancelled and status.
 * The output has `shows`, the UTC instant of each show date (earliest first), instead of dates and start time.
 */
export const createEventSchema = z
  .object({
    ...eventFields,
    country: eventFields.country.default(null),
    ticketUrl: eventFields.ticketUrl.default(null),
    posterId: eventFields.posterId.default(null),
    isCancelled: eventFields.isCancelled.default(false),
    status: eventFields.status.default("draft"),
  })
  .transform(({ showDates, startTime, ...fields }, ctx) => ({
    ...fields,
    shows: showInstants(
      { showDates, startTime, timezone: fields.timezone },
      ctx,
    ),
  }));
export type CreateEvent = z.output<typeof createEventSchema>;

const SHOW_KEYS = ["showDates", "startTime", "timezone"] as const;

/**
 * PATCH body: any subset of the fields. The show dates, start time and time zone decide the show instants
 * together, so they are sent together or not at all; when sent, `shows` replaces every show of the event.
 */
export const patchEventSchema = z
  .object(eventFields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  })
  .refine(
    (v) =>
      SHOW_KEYS.every((k) => v[k] !== undefined) ||
      SHOW_KEYS.every((k) => v[k] === undefined),
    {
      error: "Send showDates, startTime and timezone together",
      path: ["showDates"],
    },
  )
  .transform(({ showDates, startTime, ...fields }, ctx) => ({
    ...fields,
    shows:
      showDates !== undefined &&
      startTime !== undefined &&
      fields.timezone !== undefined
        ? showInstants({ showDates, startTime, timezone: fields.timezone }, ctx)
        : undefined,
  }));
export type PatchEvent = z.output<typeof patchEventSchema>;

/** What the editor sends. */
export type EventBody = z.input<typeof createEventSchema>;

export const idSchema = z.uuid();
