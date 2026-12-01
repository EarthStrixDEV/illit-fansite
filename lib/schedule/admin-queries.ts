// Admin Schedule queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one, and a
// nested db.transaction() on that connection would COMMIT it early. So an event and its shows are written
// atomically only when the caller runs it in one transaction (withUser does; tests use the same shape).
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { eventShows, events, media } from "../db/schema";
import type * as schema from "../db/schema";
import { dayKeyInZone, timeKeyInZone } from "../time";
import type { CreateEvent, PatchEvent } from "./admin-schema";
import type { AdminEvent } from "./admin-view";
import { eventPhase, type EventType } from "./types";

export type ScheduleDb = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Events newest first (by their first show), each with its show dates. `id` limits it to one event.
 * Show dates and the start time are read back in the event's own zone, so the form shows what was typed.
 */
export async function listEvents(
  db: ScheduleDb,
  id?: string,
): Promise<AdminEvent[]> {
  const rows = await db
    .select({ e: events, posterUrl: media.url })
    .from(events)
    .leftJoin(media, eq(media.id, events.posterId))
    .where(id ? eq(events.id, id) : undefined)
    .orderBy(desc(events.startsAt), asc(events.title), asc(events.id));
  if (rows.length === 0) return [];

  const shows = await db
    .select({ eventId: eventShows.eventId, startsAt: eventShows.startsAt })
    .from(eventShows)
    .where(
      inArray(
        eventShows.eventId,
        rows.map((r) => r.e.id),
      ),
    )
    .orderBy(asc(eventShows.startsAt));

  const now = new Date();
  return rows.map(({ e, posterUrl }) => {
    const own = shows.filter((s) => s.eventId === e.id).map((s) => s.startsAt);
    // An event with no show rows (saved outside the admin) still has its own start.
    const instants = own.length ? own : [e.startsAt];
    return {
      id: e.id,
      title: e.title,
      eventType: e.eventType as EventType,
      city: e.city ?? "",
      venue: e.venue ?? "",
      country: e.country,
      timezone: e.timezone,
      showDates: instants.map((s) => dayKeyInZone(s, e.timezone)),
      // A time-unknown event stores a placeholder; the form must not show it as if it had been typed.
      startTime: e.timeUnknown ? "" : timeKeyInZone(instants[0], e.timezone),
      timeUnknown: e.timeUnknown,
      ticketUrl: e.ticketUrl,
      sourceUrl: e.sourceUrl,
      posterId: e.posterId,
      posterUrl,
      isCancelled: e.isCancelled,
      status: e.status,
      phase: eventPhase({ isCancelled: e.isCancelled, shows: instants }, now),
      updatedAt: e.updatedAt.toISOString(),
    };
  });
}

export async function getEvent(
  db: ScheduleDb,
  id: string,
): Promise<AdminEvent | null> {
  return (await listEvents(db, id))[0] ?? null;
}

/** The event's own span: first show to last show (the same instant for a one-show event). */
const span = (shows: Date[]) => ({
  startsAt: shows[0],
  endsAt: shows[shows.length - 1],
});

/** Make the event's shows exactly `shows`. */
async function replaceShows(db: ScheduleDb, eventId: string, shows: Date[]) {
  await db.delete(eventShows).where(eq(eventShows.eventId, eventId));
  await db
    .insert(eventShows)
    .values(shows.map((startsAt) => ({ eventId, startsAt })));
}

export async function createEvent(
  db: ScheduleDb,
  input: CreateEvent,
): Promise<AdminEvent> {
  const { shows, ...fields } = input;
  const [row] = await db
    .insert(events)
    .values({ ...fields, ...span(shows) })
    .returning({ id: events.id });
  await replaceShows(db, row.id, shows);
  return (await getEvent(db, row.id))!;
}

export type UpdateResult =
  { status: "ok"; event: AdminEvent } | { status: "not_found" };

/**
 * Change event fields and, when `shows` is present, replace every show and move the event's span to
 * match, all in the caller's transaction. The event row is locked first, so two editors saving at once
 * are applied one after the other.
 */
export async function updateEvent(
  db: ScheduleDb,
  id: string,
  patch: PatchEvent,
): Promise<UpdateResult> {
  const [current] = await db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const { shows, ...fields } = patch;
  // Always runs, so a shows-only edit still bumps updated_at (and updated_by, by trigger).
  await db
    .update(events)
    .set({ ...fields, ...(shows ? span(shows) : {}), updatedAt: sql`now()` })
    .where(eq(events.id, id));
  if (shows) await replaceShows(db, id, shows);

  return { status: "ok", event: (await getEvent(db, id))! };
}

export type DeleteResult =
  { status: "deleted" } | { status: "published" } | { status: "not_found" };

/** Only a draft or archived event can be deleted; a published one must be archived first. Shows cascade. */
export async function deleteEvent(
  db: ScheduleDb,
  id: string,
): Promise<DeleteResult> {
  const [row] = await db
    .select({ status: events.status })
    .from(events)
    .where(eq(events.id, id))
    .for("update");
  if (!row) return { status: "not_found" };
  if (row.status === "published") return { status: "published" };
  await db.delete(events).where(eq(events.id, id));
  return { status: "deleted" };
}
