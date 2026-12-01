import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readAbout } from "@/lib/about/public-queries";
import { buildTimeline } from "@/lib/about/public-view";
import * as schema from "@/lib/db/schema";
import { readSchedule } from "@/lib/schedule/public-queries";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;
const asGuest = <T>(fn: (db: ReturnType<typeof guestDb>) => Promise<T>) =>
  as(pg, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const DAY_ONLY = "40000000-0000-0000-0000-000000000001";
const TIMED = "40000000-0000-0000-0000-000000000002";
const SOURCE = "https://example.com/notice";

beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(`
    insert into events (id, title, event_type, starts_at, timezone, time_unknown, city, source_url, status) values
      -- 18:00 in Los Angeles on Aug 15 is Aug 16 01:00 UTC: the placeholder of a day-only event.
      ('${DAY_ONLY}', 'Day only', 'concert', '2026-08-16T01:00Z', 'America/Los_Angeles', true, 'Los Angeles', '${SOURCE}', 'published'),
      ('${TIMED}', 'With time', 'concert', '2026-09-01T11:30Z', 'Asia/Seoul', false, 'Seoul', '${SOURCE}', 'published');
    insert into event_shows (event_id, starts_at) values
      ('${DAY_ONLY}', '2026-08-16T01:00Z'),
      ('${TIMED}', '2026-09-01T11:30Z');
  `);
});
afterAll(async () => {
  await pg.close();
});

describe("time_unknown on the events table", () => {
  it("defaults to false for a row saved without it", async () => {
    await pg.exec(`insert into events (title, event_type, starts_at, status)
      values ('Plain row', 'other', now(), 'draft')`);
    const { rows } = await pg.query<{ time_unknown: boolean }>(
      `select time_unknown from events where title = 'Plain row'`,
    );
    expect(rows[0].time_unknown).toBe(false);
    await pg.exec(`delete from events where title = 'Plain row'`);
  });

  it("is not nullable", async () => {
    await expect(
      pg.exec(`insert into events (title, event_type, starts_at, time_unknown)
        values ('Null flag', 'other', now(), null)`),
    ).rejects.toThrow();
  });
});

describe("public schedule read carries the flag", () => {
  it("returns timeUnknown and the venue zone for every event", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(
      list.map((e) => [e.title, e.timeUnknown, e.timeZone, e.shows]),
    ).toEqual([
      ["Day only", true, "America/Los_Angeles", ["2026-08-16T01:00:00.000Z"]],
      ["With time", false, "Asia/Seoul", ["2026-09-01T11:30:00.000Z"]],
    ]);
  });

  it("survives the JSON cache unchanged", async () => {
    const list = await asGuest((db) => readSchedule(db));
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
  });
});

describe("the About timeline", () => {
  it("dates a time-unknown event by its venue's day", async () => {
    const about = await asGuest((db) => readAbout(db));
    const items = buildTimeline(about.releases, about.events);
    const dayOnly = items.find((i) => i.title === "Day only");
    // Not Aug 16 (the Korea date of the placeholder).
    expect(dayOnly).toMatchObject({ day: "2026-08-15", endDay: "2026-08-15" });
    expect(items.find((i) => i.title === "With time")).toMatchObject({
      day: "2026-09-01",
    });
  });
});
