// Imports data/content/events.json: official ILLIT activities, one row per stop (city and venue) with its show dates.
// Natural key: title + first show date (in the venue's zone) + city. A new event is a draft; an existing one keeps its
// status (an editor may have published it) and is never un-cancelled. Its shows are rewritten to match the file.
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { eventShows, events } from "../../lib/db/schema";
import { EVENT_TYPES } from "../../lib/schedule/types";
import { dayKeyInZone, isValidTimeZone, zonedToUtc } from "../../lib/time";
import {
  readContent,
  sourceUrl,
  type ContentDb,
  type ImportResult,
} from "./shared";

/** What a show with no time gets: the brief says to assume 18:00 local. */
export const DEFAULT_SHOW_TIME = "18:00";

const SHOW = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?$/;

/** "2026-12-23T18:30" or "2026-12-23" to the UTC instant, read in the venue's zone. Throws on a time that does not exist. */
export function showToInstant(show: string, zone: string): Date {
  const m = SHOW.exec(show);
  if (!m) throw new RangeError(`Use YYYY-MM-DD or YYYY-MM-DDTHH:mm: ${show}`);
  return zonedToUtc(m[1], m[2] ?? DEFAULT_SHOW_TIME, zone);
}

const text = (max: number) => z.string().trim().min(1).max(max);

export const eventRowSchema = z
  .object({
    title: text(200),
    eventType: z.enum(EVENT_TYPES),
    timezone: text(60).refine(isValidTimeZone, "Unknown IANA time zone"),
    shows: z.array(z.string().regex(SHOW, "Use YYYY-MM-DD[THH:mm]")).min(1),
    venue: text(200).nullable(),
    city: text(100).nullable(),
    country: text(100).nullable(),
    ticketUrl: sourceUrl.nullable(),
    sourceUrl,
    isCancelled: z.boolean(),
    // Context for editors. The events table has no notes column, so the importer does not write it.
    notes: z.string().trim().max(600),
  })
  .superRefine((row, ctx) => {
    const instants = new Set<number>();
    row.shows.forEach((s, i) => {
      try {
        const t = showToInstant(s, row.timezone).getTime();
        if (instants.has(t))
          ctx.addIssue({
            code: "custom",
            path: ["shows", i],
            message: "Duplicate show",
          });
        instants.add(t);
      } catch (e) {
        ctx.addIssue({
          code: "custom",
          path: ["shows", i],
          message: e instanceof Error ? e.message : "Invalid show",
        });
      }
    });
  });

export const eventsFileSchema = z
  .array(eventRowSchema)
  .superRefine((rows, ctx) => {
    const seen = new Set<string>();
    rows.forEach((r, i) => {
      const first = [...r.shows].sort()[0];
      const key = [r.title, first.slice(0, 10), r.city ?? ""].join("|");
      if (seen.has(key))
        ctx.addIssue({
          code: "custom",
          path: [i, "title"],
          message: "Same title, first show date and city as another row",
        });
      seen.add(key);
    });
  });

export type EventContent = z.infer<typeof eventsFileSchema>[number];

/** Upserts already validated rows in one transaction. Exported so tests can run it on their own rows. */
export async function upsertEvents(
  db: ContentDb,
  rows: EventContent[],
): Promise<ImportResult> {
  let created = 0;
  let updated = 0;

  await db.transaction(async (tx) => {
    for (const row of rows) {
      const instants = row.shows
        .map((s) => showToInstant(s, row.timezone))
        .sort((a, b) => a.getTime() - b.getTime());
      const first = instants[0];
      const firstDay = dayKeyInZone(first, row.timezone);

      // Match on title and city, then on the first show's local date, so a changed show time still finds its row.
      const candidates = await tx
        .select({
          id: events.id,
          startsAt: events.startsAt,
          isCancelled: events.isCancelled,
        })
        .from(events)
        .where(
          and(
            eq(events.title, row.title),
            row.city === null ? isNull(events.city) : eq(events.city, row.city),
          ),
        );
      const existing = candidates.find(
        (c) => dayKeyInZone(c.startsAt, row.timezone) === firstDay,
      );

      const fields = {
        eventType: row.eventType,
        startsAt: first,
        endsAt: instants[instants.length - 1],
        timezone: row.timezone,
        venue: row.venue,
        city: row.city,
        country: row.country,
        ticketUrl: row.ticketUrl,
        sourceUrl: row.sourceUrl,
      };

      let id: string;
      if (existing) {
        id = existing.id;
        await tx
          .update(events)
          .set({
            ...fields,
            // Never lift a cancellation an editor set.
            isCancelled: existing.isCancelled || row.isCancelled,
          })
          .where(eq(events.id, id));
        updated += 1;
      } else {
        const [inserted] = await tx
          .insert(events)
          .values({
            title: row.title,
            ...fields,
            isCancelled: row.isCancelled,
            status: "draft",
          })
          .returning({ id: events.id });
        id = inserted.id;
        created += 1;
      }

      await tx.delete(eventShows).where(eq(eventShows.eventId, id));
      await tx
        .insert(eventShows)
        .values(instants.map((startsAt) => ({ eventId: id, startsAt })));
    }
  });

  return { created, updated };
}

/** Reads data/content/events.json and upserts it. A missing file is skipped. */
export async function importEvents(db: ContentDb): Promise<ImportResult> {
  const rows = await readContent("events", eventsFileSchema);
  if (!rows) return { created: 0, updated: 0 };
  return upsertEvents(db, rows);
}
