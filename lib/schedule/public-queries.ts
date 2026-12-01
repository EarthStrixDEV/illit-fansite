// Public Schedule read. `readSchedule` takes any Drizzle Postgres database, so tests run it on PGlite as `site_app`
// (RLS applies). On the site it runs through `cachedRead`, which is a tagged guest read.
// The explicit `published` filter repeats what RLS already guarantees, so the query is right on any connection.
import { asc, eq, inArray } from "drizzle-orm";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import { eventShows, events } from "../db/schema";
import type { ReadDb } from "../members/public-queries";
import { safeHttpUrl } from "../members/public-view";
import type { ScheduleEvent } from "./public-types";
import { EVENT_TYPES, type EventType } from "./types";

const isEventType = (value: string): value is EventType =>
  (EVENT_TYPES as readonly string[]).includes(value);

/** Published events with their show dates, earliest first. */
export async function readSchedule(db: ReadDb): Promise<ScheduleEvent[]> {
  const rows = await db
    .select({
      id: events.id,
      title: events.title,
      eventType: events.eventType,
      startsAt: events.startsAt,
      timeUnknown: events.timeUnknown,
      timezone: events.timezone,
      city: events.city,
      venue: events.venue,
      ticketUrl: events.ticketUrl,
      sourceUrl: events.sourceUrl,
      isCancelled: events.isCancelled,
    })
    .from(events)
    .where(eq(events.status, "published"))
    .orderBy(asc(events.startsAt), asc(events.title));

  const showRows = rows.length
    ? await db
        .select({ eventId: eventShows.eventId, startsAt: eventShows.startsAt })
        .from(eventShows)
        .where(
          inArray(
            eventShows.eventId,
            rows.map((r) => r.id),
          ),
        )
        .orderBy(asc(eventShows.startsAt))
    : [];

  const showsByEvent = new Map<string, string[]>();
  for (const { eventId, startsAt } of showRows) {
    const list = showsByEvent.get(eventId) ?? [];
    list.push(startsAt.toISOString());
    showsByEvent.set(eventId, list);
  }

  return rows.flatMap((row) => {
    if (!isEventType(row.eventType)) return [];
    const shows = showsByEvent.get(row.id) ?? [];
    const event: ScheduleEvent = {
      id: row.id,
      title: row.title,
      eventType: row.eventType,
      city: row.city,
      venue: row.venue,
      ticketUrl: safeHttpUrl(row.ticketUrl),
      sourceUrl: safeHttpUrl(row.sourceUrl),
      isCancelled: row.isCancelled,
      shows: shows.length > 0 ? shows : [row.startsAt.toISOString()],
      timeUnknown: row.timeUnknown,
      timeZone: row.timezone,
    };
    return [event];
  });
}

/** The /schedule page. Refreshes when any event or show is saved (the CMS revalidates `eventTags()`, which include this tag). */
export const getSchedule = cachedRead(
  "schedule:all",
  [TAG.events],
  readSchedule,
  [] as ScheduleEvent[],
);
