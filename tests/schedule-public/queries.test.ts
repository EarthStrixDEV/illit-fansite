import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { readSchedule } from "@/lib/schedule/public-queries";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
const asGuest = <T>(fn: (db: ReturnType<typeof guestDb>) => Promise<T>) =>
  as(pg, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const EVENT = (n: number) =>
  `40000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const SOURCE = "https://example.com/notice";

beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(`
    insert into events (id, title, event_type, starts_at, city, venue, ticket_url, source_url, is_cancelled, status) values
      -- Inserted out of order on purpose: the Tokyo stop starts before the Seoul one.
      ('${EVENT(1)}', 'Seoul stop', 'concert', '2026-08-22T09:00Z', 'Seoul', 'Arena', 'https://example.com/tickets', '${SOURCE}', false, 'published'),
      ('${EVENT(2)}', 'Tokyo stop', 'concert', '2026-07-23T09:00Z', 'Tokyo', 'Dome', 'javascript:alert(1)', '${SOURCE}', false, 'published'),
      ('${EVENT(3)}', 'Draft stop', 'concert', '2026-09-01T09:00Z', 'Busan', null, null, null, false, 'draft'),
      ('${EVENT(4)}', 'Cancelled fan meeting', 'fanmeet', '2026-09-10T09:00Z', null, null, null, '${SOURCE}', true, 'published'),
      ('${EVENT(5)}', 'No shows yet', 'other', '2026-10-01T09:00Z', null, null, null, '${SOURCE}', false, 'published');

    -- Shows inserted out of order on purpose: the 26th before the 23rd.
    insert into event_shows (event_id, starts_at) values
      ('${EVENT(1)}', '2026-08-22T09:00Z'),
      ('${EVENT(2)}', '2026-07-26T09:00Z'),
      ('${EVENT(2)}', '2026-07-23T09:00Z'),
      ('${EVENT(2)}', '2026-07-25T09:00Z'),
      ('${EVENT(3)}', '2026-09-01T09:00Z'),
      ('${EVENT(4)}', '2026-09-10T09:00Z');
  `);
});
afterAll(async () => {
  await pg.close();
});

describe("public schedule read", () => {
  it("returns only published events, earliest first, and hides drafts", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(list.map((e) => e.title)).toEqual([
      "Tokyo stop",
      "Seoul stop",
      "Cancelled fan meeting",
      "No shows yet",
    ]);
  });

  it("gives each event its shows in time order, as UTC ISO strings", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(list.find((e) => e.title === "Tokyo stop")!.shows).toEqual([
      "2026-07-23T09:00:00.000Z",
      "2026-07-25T09:00:00.000Z",
      "2026-07-26T09:00:00.000Z",
    ]);
  });

  it("keeps a cancelled event, flagged", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(
      list.find((e) => e.title === "Cancelled fan meeting")!.isCancelled,
    ).toBe(true);
    expect(list.find((e) => e.title === "Seoul stop")!.isCancelled).toBe(false);
  });

  it("falls back to the event's own start when it has no show rows", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(list.find((e) => e.title === "No shows yet")!.shows).toEqual([
      "2026-10-01T09:00:00.000Z",
    ]);
  });

  it("passes places and http links through, and drops a non-http link", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(list.find((e) => e.title === "Seoul stop")).toMatchObject({
      city: "Seoul",
      venue: "Arena",
      ticketUrl: "https://example.com/tickets",
      sourceUrl: SOURCE,
      eventType: "concert",
    });
    expect(list.find((e) => e.title === "Tokyo stop")!.ticketUrl).toBeNull();
  });

  it("returns a result that survives the JSON cache unchanged", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
  });

  it("returns an empty list when nothing is published", async () => {
    const empty = await createMigratedDb();
    try {
      const list = await as(empty, null, (tx) =>
        readSchedule(drizzle(tx as unknown as PGlite, { schema })),
      );
      expect(list).toEqual([]);
    } finally {
      await empty.close();
    }
  });
});

describe("guest access", () => {
  it("a guest cannot read draft events or their shows directly", async () => {
    const rows = await asGuest(async (db) => {
      const e = await db.select().from(schema.events);
      const s = await db.select().from(schema.eventShows);
      return { titles: e.map((x) => x.title), shows: s.map((x) => x.eventId) };
    });
    expect(rows.titles).not.toContain("Draft stop");
    expect(rows.shows).not.toContain(EVENT(3));
  });
});
