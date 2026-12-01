// Input rules for the admin Schedule API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { MEMBER_STATUSES } from "@/lib/members/admin-view";
import { isValidTimeZone, zonedToUtc } from "@/lib/time";
import { EVENT_TYPES, UNKNOWN_TIME_PLACEHOLDER } from "./types";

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
  /**
   * Wall-clock start time at the venue, shared by every show date. Needed unless `timeUnknown` is true;
   * sending one (without `timeUnknown`) saves the event as "time known".
   */
  startTime: z.string().regex(TIME_RE, "Use a 24-hour time like 18:00"),
  /** True when only the day is known ("Start time not known yet"). The shows are then saved at a placeholder time. */
  timeUnknown: z.boolean(),
  timezone: z
    .string({ error: "Venue timezone is required" })
    .refine(isValidTimeZone, "Unknown time zone"),
  ticketUrl: optionalLink,
  sourceUrl,
  posterId: z.uuid().nullable(),
  isCancelled: z.boolean(),
  status: z.enum(MEMBER_STATUSES),
};

type ShowInput = {
  showDates: string[];
  /** Absent when `timeUnknown` is true. */
  startTime?: string;
  timeUnknown: boolean;
  timezone: string;
};

/**
 * The UTC instant of every show, earliest first. A wall-clock time that does not exist in the zone (the
 * hour skipped when clocks go forward) is reported on `startTime` instead of throwing.
 * With `timeUnknown` the shows are saved at the placeholder time (`UNKNOWN_TIME_PLACEHOLDER`). A start time
 * together with "not known yet" is a mistake in the request, so it is refused rather than guessed at.
 */
function showInstants(
  { showDates, startTime, timeUnknown, timezone }: ShowInput,
  ctx: z.RefinementCtx,
): Date[] {
  if (timeUnknown !== (startTime === undefined)) {
    ctx.addIssue({
      code: "custom",
      path: ["startTime"],
      message: timeUnknown
        ? "Leave the start time empty when it is not known yet"
        : "Start time is required",
    });
    return z.NEVER;
  }
  const time = startTime ?? UNKNOWN_TIME_PLACEHOLDER;
  const instants: Date[] = [];
  for (const date of [...showDates].sort()) {
    try {
      instants.push(zonedToUtc(date, time, timezone));
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      ctx.addIssue({
        code: "custom",
        path: ["startTime"],
        message: `${date} ${time} does not exist in ${timezone} (the clocks skip that hour). Pick another start time.`,
      });
      return z.NEVER;
    }
  }
  return instants;
}

/**
 * POST body. Everything the form has is needed except country, ticket link, poster, cancelled and status.
 * The start time is needed unless `timeUnknown` is true.
 * The output has `shows`, the UTC instant of each show date (earliest first), instead of dates and start time.
 */
export const createEventSchema = z
  .object({
    ...eventFields,
    startTime: eventFields.startTime.optional(),
    timeUnknown: eventFields.timeUnknown.default(false),
    country: eventFields.country.default(null),
    ticketUrl: eventFields.ticketUrl.default(null),
    posterId: eventFields.posterId.default(null),
    isCancelled: eventFields.isCancelled.default(false),
    status: eventFields.status.default("draft"),
  })
  .transform(({ showDates, startTime, ...fields }, ctx) => ({
    ...fields,
    shows: showInstants(
      {
        showDates,
        startTime,
        timeUnknown: fields.timeUnknown,
        timezone: fields.timezone,
      },
      ctx,
    ),
  }));
export type CreateEvent = z.output<typeof createEventSchema>;

/**
 * PATCH body: any subset of the fields. The show dates, start time (or `timeUnknown: true`) and time zone decide
 * the show instants together, so they are sent together or not at all; when sent, `shows` replaces every show of the
 * event. Sending a start time clears `timeUnknown`; `timeUnknown: true` needs no start time.
 */
export const patchEventSchema = z
  .object(eventFields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  })
  .refine(
    (v) => {
      const sent = [
        v.showDates !== undefined,
        v.startTime !== undefined || v.timeUnknown === true,
        v.timezone !== undefined,
      ];
      return sent.every(Boolean) || !sent.some(Boolean);
    },
    {
      error: "Send showDates, startTime (or timeUnknown) and timezone together",
      path: ["showDates"],
    },
  )
  .refine((v) => !(v.timeUnknown === false && v.startTime === undefined), {
    // "Time known" only means something together with the time that makes it known.
    error: "Start time is required",
    path: ["startTime"],
  })
  .transform(({ showDates, startTime, timeUnknown, ...fields }, ctx) => {
    if (
      showDates === undefined ||
      fields.timezone === undefined ||
      (startTime === undefined && timeUnknown !== true)
    )
      return { ...fields, shows: undefined, timeUnknown: undefined };
    return {
      ...fields,
      shows: showInstants(
        {
          showDates,
          startTime,
          timeUnknown: timeUnknown === true,
          timezone: fields.timezone,
        },
        ctx,
      ),
      // Saving with a time set clears the flag.
      timeUnknown: timeUnknown === true,
    };
  });
export type PatchEvent = z.output<typeof patchEventSchema>;

/** What the editor sends. */
export type EventBody = z.input<typeof createEventSchema>;

export const idSchema = z.uuid();
