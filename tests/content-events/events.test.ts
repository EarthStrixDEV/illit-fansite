import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { eventPhase, type EventType } from "@/lib/schedule/types";
import {
  eventRowSchema,
  eventsFileSchema,
  importEvents,
  isDateOnlyShow,
  showToInstant,
  upsertEvents,
  type EventContent,
} from "@/scripts/content/events";
import { seed } from "@/scripts/seed-core";
import { createMigratedDb } from "../db/helpers";

let pg: PGlite;
const db = () => drizzle(pg, { schema });

beforeAll(async () => {
  pg = await createMigratedDb();
  await seed(db());
});
afterAll(async () => {
  await pg.close();
});

const rows = async <T>(sql: string, params: unknown[] = []) =>
  (await pg.query<T>(sql, params)).rows;

async function readJson(): Promise<unknown[]> {
  const file = path.join(process.cwd(), "data", "content", "events.json");
  return JSON.parse(await readFile(file, "utf8")) as unknown[];
}

const BASE = {
  title: "Test Stop",
  eventType: "concert",
  timezone: "Asia/Tokyo",
  shows: ["2030-05-01T18:30", "2030-05-02T18:30"],
  venue: "Test Hall",
  city: "Osaka",
  country: "Japan",
  ticketUrl: null,
  sourceUrl: "https://example.com/notice",
  isCancelled: false,
  notes: "test",
};

describe("events.json", () => {
  it("validates, every row has an http(s) source, and the rows are unique", async () => {
    const parsed = eventsFileSchema.parse(await readJson());
    expect(parsed.length).toBeGreaterThan(20);
    for (const r of parsed) {
      expect(r.sourceUrl).toMatch(/^https?:\/\//);
      expect(r.shows.length).toBeGreaterThan(0);
    }
  });

  it("has the first tour: one row per city, with the official show counts", async () => {
    const parsed = eventsFileSchema.parse(await readJson());
    const tour = parsed.filter((r) =>
      r.title.startsWith("ILLIT LIVE 'PRESS START'"),
    );
    const shows = (t: string) =>
      tour.find((r) => r.title.endsWith(t))?.shows.length;
    expect(shows("in SEOUL")).toBe(2);
    expect(shows("in TOKYO")).toBe(3);
    expect(shows("in HONG KONG")).toBe(2);
    // 7 cities and 15 shows in the original tour, then the two encore stops (2 + 4 shows).
    const original = tour.filter((r) => !r.title.includes("ENCORE"));
    expect(original).toHaveLength(7);
    expect(original.reduce((n, r) => n + r.shows.length, 0)).toBe(15);
    const chiba = tour.find((r) => r.title.endsWith("ENCORE in JAPAN"));
    expect(chiba?.shows).toEqual([
      "2026-12-23T18:30",
      "2026-12-24T18:30",
      "2026-12-26T17:00",
      "2026-12-27T17:00",
    ]);
    expect(chiba?.ticketUrl).toMatch(/^https:\/\/illit-official\.jp\//);
  });
});

describe("row validation", () => {
  it("rejects a row with no source, a bad URL, an unknown zone, a bad type and a bad show", () => {
    expect(eventRowSchema.safeParse(BASE).success).toBe(true);
    const bad = (patch: Record<string, unknown>) =>
      eventRowSchema.safeParse({ ...BASE, ...patch }).success;
    expect(bad({ sourceUrl: "" })).toBe(false);
    expect(bad({ sourceUrl: undefined })).toBe(false);
    expect(bad({ sourceUrl: "not a url" })).toBe(false);
    expect(bad({ ticketUrl: "ftp://example.com" })).toBe(false);
    expect(bad({ timezone: "Mars/Olympus" })).toBe(false);
    expect(bad({ eventType: "party" })).toBe(false);
    expect(bad({ shows: [] })).toBe(false);
    expect(bad({ shows: ["2030-02-30"] })).toBe(false);
    expect(bad({ shows: ["2030-05-01T25:00"] })).toBe(false);
    expect(bad({ shows: ["2030-05-01", "2030-05-01T18:00"] })).toBe(false);
  });

  it("takes a row whose shows all have a time or all have none, never a mix", () => {
    const ok = (shows: string[]) =>
      eventRowSchema.safeParse({ ...BASE, shows }).success;
    expect(ok(["2030-05-01T18:30", "2030-05-02T19:00"])).toBe(true);
    expect(ok(["2030-05-01", "2030-05-02"])).toBe(true);
    // The flag is per event: a mixed row would show the placeholder 18:00 as a real time.
    expect(ok(["2030-05-01T18:30", "2030-05-02"])).toBe(false);
  });

  it("rejects two rows with the same title, first show date and city", () => {
    const dup = [BASE, { ...BASE, shows: ["2030-05-01T20:00"] }];
    expect(eventsFileSchema.safeParse(dup).success).toBe(false);
    const otherCity = [BASE, { ...BASE, city: "Kobe" }];
    expect(eventsFileSchema.safeParse(otherCity).success).toBe(true);
  });
});

describe("showToInstant", () => {
  it("reads the show in the venue's zone and assumes 18:00 for a date only", () => {
    expect(showToInstant("2026-12-23T18:30", "Asia/Tokyo").toISOString()).toBe(
      "2026-12-23T09:30:00.000Z",
    );
    expect(showToInstant("2026-03-14", "Asia/Seoul").toISOString()).toBe(
      "2026-03-14T09:00:00.000Z",
    );
    expect(
      showToInstant("2026-08-15", "America/Los_Angeles").toISOString(),
    ).toBe("2026-08-16T01:00:00.000Z");
  });
});

describe("importEvents", () => {
  it("creates every event as a draft with its shows", async () => {
    const file = eventsFileSchema.parse(await readJson());
    const result = await importEvents(db());
    expect(result).toEqual({ created: file.length, updated: 0 });

    const [{ n }] = await rows<{ n: number }>(
      `select count(*)::int as n from events`,
    );
    expect(n).toBe(file.length);
    const [{ nonDraft }] = await rows<{ nonDraft: number }>(
      `select count(*)::int as "nonDraft" from events where status <> 'draft'`,
    );
    expect(nonDraft).toBe(0);
    const [{ noSource }] = await rows<{ noSource: number }>(
      `select count(*)::int as "noSource" from events where btrim(coalesce(source_url, '')) = ''`,
    );
    expect(noSource).toBe(0);

    const [{ showCount }] = await rows<{ showCount: number }>(
      `select count(*)::int as "showCount" from event_shows`,
    );
    expect(showCount).toBe(file.reduce((sum, r) => sum + r.shows.length, 0));
  });

  it("marks exactly the date-only events of the file as time unknown", async () => {
    const file = eventsFileSchema.parse(await readJson());
    const unknown = file.filter((r) => r.shows.every(isDateOnlyShow));
    expect(unknown).toHaveLength(23);

    const flagged = await rows<{ title: string; city: string | null }>(
      `select title, city from events where time_unknown order by title, city`,
    );
    expect(flagged).toHaveLength(unknown.length);
    expect(new Set(flagged.map((r) => `${r.title}|${r.city}`))).toEqual(
      new Set(unknown.map((r) => `${r.title}|${r.city}`)),
    );
    // An event with real times is not flagged.
    const [{ n }] = await rows<{ n: number }>(
      `select count(*)::int as n from events where title = $1 and not time_unknown`,
      ["ILLIT LIVE 'PRESS START' ENCORE in JAPAN"],
    );
    expect(n).toBe(1);
  });

  it("sets starts_at to the first show and ends_at to the last, in the venue's zone", async () => {
    const [chiba] = await rows<{
      starts_at: Date;
      ends_at: Date;
      timezone: string;
      city: string;
      status: string;
    }>(
      `select starts_at, ends_at, timezone, city, status from events where title = $1`,
      ["ILLIT LIVE 'PRESS START' ENCORE in JAPAN"],
    );
    expect(chiba.starts_at.toISOString()).toBe("2026-12-23T09:30:00.000Z");
    expect(chiba.ends_at.toISOString()).toBe("2026-12-27T08:00:00.000Z");
    expect(chiba.timezone).toBe("Asia/Tokyo");
    expect(chiba.city).toBe("Funabashi");
    expect(chiba.status).toBe("draft");

    const shows = await rows<{ starts_at: Date }>(
      `select s.starts_at from event_shows s join events e on e.id = s.event_id where e.title = $1 order by s.starts_at`,
      ["ILLIT LIVE 'PRESS START' ENCORE in JAPAN"],
    );
    expect(shows.map((s) => s.starts_at.toISOString())).toEqual([
      "2026-12-23T09:30:00.000Z",
      "2026-12-24T09:30:00.000Z",
      "2026-12-26T08:00:00.000Z",
      "2026-12-27T08:00:00.000Z",
    ]);
  });

  it("tells past from upcoming by the date: the Incheon encore is over, Chiba is not", async () => {
    const NOW = new Date("2026-11-30T14:00:00Z");
    const phase = async (title: string) => {
      const shows = await rows<{ starts_at: Date }>(
        `select s.starts_at from event_shows s join events e on e.id = s.event_id where e.title = $1`,
        [title],
      );
      return eventPhase(
        { isCancelled: false, shows: shows.map((s) => s.starts_at) },
        NOW,
      );
    };
    expect(await phase("ILLIT LIVE 'PRESS START' ENCORE in KOREA")).toBe(
      "past",
    );
    expect(await phase("ILLIT LIVE 'PRESS START' ENCORE in JAPAN")).toBe(
      "upcoming",
    );
    expect(await phase("77th NHK Kohaku Uta Gassen")).toBe("upcoming");
    expect(await phase("2026 MAMA Awards")).toBe("past");
  });

  it("reruns without duplicates", async () => {
    const file = eventsFileSchema.parse(await readJson());
    const before = await rows<{ id: string }>(
      `select id from events order by id`,
    );
    const result = await importEvents(db());
    expect(result).toEqual({ created: 0, updated: file.length });
    const after = await rows<{ id: string }>(
      `select id from events order by id`,
    );
    expect(after).toEqual(before);
    const [{ showCount }] = await rows<{ showCount: number }>(
      `select count(*)::int as "showCount" from event_shows`,
    );
    expect(showCount).toBe(file.reduce((sum, r) => sum + r.shows.length, 0));
  });

  it("keeps an editor's published status and cancellation, and rewrites the shows", async () => {
    const one = eventRowSchema.parse(BASE);
    expect(await upsertEvents(db(), [one])).toEqual({ created: 1, updated: 0 });
    await pg.query(
      `update events set status = 'published', is_cancelled = true where title = 'Test Stop'`,
    );

    // Same event, a changed venue, one show dropped, a new time on the first one.
    const changed: EventContent = {
      ...one,
      venue: "New Hall",
      shows: ["2030-05-01T19:00"],
      isCancelled: false,
    };
    expect(await upsertEvents(db(), [changed])).toEqual({
      created: 0,
      updated: 1,
    });

    const [row] = await rows<{
      status: string;
      is_cancelled: boolean;
      venue: string;
      starts_at: Date;
      ends_at: Date;
    }>(
      `select status, is_cancelled, venue, starts_at, ends_at from events where title = 'Test Stop'`,
    );
    expect(row.status).toBe("published");
    expect(row.is_cancelled).toBe(true);
    expect(row.venue).toBe("New Hall");
    expect(row.starts_at.toISOString()).toBe("2030-05-01T10:00:00.000Z");
    expect(row.ends_at.toISOString()).toBe("2030-05-01T10:00:00.000Z");

    const shows = await rows<{ starts_at: Date }>(
      `select s.starts_at from event_shows s join events e on e.id = s.event_id where e.title = 'Test Stop'`,
    );
    expect(shows).toHaveLength(1);
    const [{ n }] = await rows<{ n: number }>(
      `select count(*)::int as n from events where title = 'Test Stop'`,
    );
    expect(n).toBe(1);
  });

  it("treats a different city as a different event, and null as its own city", async () => {
    const a = eventRowSchema.parse({ ...BASE, title: "Two Cities" });
    const b = { ...a, city: "Kobe" };
    const c = { ...a, city: null };
    expect(await upsertEvents(db(), [a, b, c])).toEqual({
      created: 3,
      updated: 0,
    });
    expect(await upsertEvents(db(), [a, b, c])).toEqual({
      created: 0,
      updated: 3,
    });
  });

  it("sets time_unknown for date-only shows, keeps 18:00 local as the stored value, and a rerun updates the flag but never the status", async () => {
    const flag = async () =>
      (
        await rows<{
          time_unknown: boolean;
          status: string;
          starts_at: Date;
          n: number;
        }>(
          `select e.time_unknown, e.status, e.starts_at, (select count(*)::int from event_shows s where s.event_id = e.id) as n
             from events e where e.title = 'Day Only Stop'`,
        )
      )[0];

    const dateOnly = eventRowSchema.parse({
      ...BASE,
      title: "Day Only Stop",
      shows: ["2030-06-01", "2030-06-02"],
    });
    expect(await upsertEvents(db(), [dateOnly])).toEqual({
      created: 1,
      updated: 0,
    });
    let row = await flag();
    expect(row.time_unknown).toBe(true);
    expect(row.n).toBe(2);
    // 18:00 in Tokyo is 09:00 UTC: the internal sort value, not shown anywhere.
    expect(row.starts_at.toISOString()).toBe("2030-06-01T09:00:00.000Z");

    // An editor publishes it; the next import learns the real time. The flag clears, the status stays.
    await pg.query(
      `update events set status = 'published' where title = 'Day Only Stop'`,
    );
    const timed = {
      ...dateOnly,
      shows: ["2030-06-01T19:00", "2030-06-02T19:00"],
    };
    expect(await upsertEvents(db(), [timed])).toEqual({
      created: 0,
      updated: 1,
    });
    row = await flag();
    expect(row).toMatchObject({ time_unknown: false, status: "published" });
    expect(row.starts_at.toISOString()).toBe("2030-06-01T10:00:00.000Z");

    // And back: the file drops the time again.
    expect(await upsertEvents(db(), [dateOnly])).toEqual({
      created: 0,
      updated: 1,
    });
    row = await flag();
    expect(row).toMatchObject({ time_unknown: true, status: "published" });
  });

  it("writes nothing when one row is invalid at the database", async () => {
    const good = eventRowSchema.parse({ ...BASE, title: "Atomic A" });
    const bad = {
      ...eventRowSchema.parse({ ...BASE, title: "Atomic B" }),
      eventType: "party" as EventType,
    };
    await expect(upsertEvents(db(), [good, bad])).rejects.toThrow();
    const [{ n }] = await rows<{ n: number }>(
      `select count(*)::int as n from events where title like 'Atomic %'`,
    );
    expect(n).toBe(0);
  });
});
