import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  updateEvent,
} from "@/lib/schedule/admin-queries";
import {
  createEventSchema,
  patchEventSchema,
} from "@/lib/schedule/admin-schema";
import { writeFailure } from "@/lib/schedule/admin-http";
import { createMigratedDb } from "../db/helpers";
import { EDITOR, POSTER, seedBasics, withUserOn } from "./helpers";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate events cascade");
});

const run = <T>(fn: Parameters<typeof withUserOn<T>>[2]) =>
  withUserOn(pg, EDITOR, fn);

const body = (over: Record<string, unknown> = {}) => ({
  title: "Press Start 2026",
  eventType: "concert",
  city: "Tokyo",
  venue: "Toyota Arena Tokyo",
  showDates: ["2026-07-23", "2026-07-25", "2026-07-26"],
  startTime: "18:00",
  timezone: "Asia/Tokyo",
  sourceUrl: "https://example.com/notice/1",
  ...over,
});

const event = (over: Record<string, unknown> = {}) =>
  createEventSchema.parse(body(over));
const patch = (over: Record<string, unknown>) => patchEventSchema.parse(over);
const mk = (over: Record<string, unknown> = {}) =>
  run((db) => createEvent(db, event(over)));

/** The stored instants, straight from the tables. */
async function stored(id: string) {
  const e = await pg.query<{ starts_at: Date; ends_at: Date | null }>(
    "select starts_at, ends_at from events where id = $1",
    [id],
  );
  const s = await pg.query<{ starts_at: Date }>(
    "select starts_at from event_shows where event_id = $1 order by starts_at",
    [id],
  );
  return {
    startsAt: e.rows[0].starts_at.toISOString(),
    endsAt: e.rows[0].ends_at?.toISOString() ?? null,
    shows: s.rows.map((r) => r.starts_at.toISOString()),
  };
}

describe("createEvent", () => {
  it("saves the event with one show per date and the span first show to last show", async () => {
    const created = await mk({
      country: "Japan",
      ticketUrl: "https://example.com/tickets",
      posterId: POSTER,
    });

    expect(created).toMatchObject({
      title: "Press Start 2026",
      eventType: "concert",
      city: "Tokyo",
      venue: "Toyota Arena Tokyo",
      country: "Japan",
      timezone: "Asia/Tokyo",
      ticketUrl: "https://example.com/tickets",
      sourceUrl: "https://example.com/notice/1",
      posterId: POSTER,
      posterUrl: "https://blob.test/media/poster.webp",
      isCancelled: false,
      status: "draft",
    });
    // 18:00 JST is 09:00 UTC.
    expect(await stored(created.id)).toEqual({
      startsAt: "2026-07-23T09:00:00.000Z",
      endsAt: "2026-07-26T09:00:00.000Z",
      shows: [
        "2026-07-23T09:00:00.000Z",
        "2026-07-25T09:00:00.000Z",
        "2026-07-26T09:00:00.000Z",
      ],
    });
  });

  it("gives the form back the dates and time that were typed, in the venue zone", async () => {
    const created = await mk({
      showDates: ["2026-07-26", "2026-07-23"],
      startTime: "23:30",
    });
    expect(created.showDates).toEqual(["2026-07-23", "2026-07-26"]);
    expect(created.startTime).toBe("23:30");
  });

  it("a one-show event has the same start and end", async () => {
    const created = await mk({ showDates: ["2026-07-23"] });
    const s = await stored(created.id);
    expect(s.shows).toHaveLength(1);
    expect(s.endsAt).toBe(s.startsAt);
  });

  it("stores New York shows at the right instants across the daylight-saving change", async () => {
    // US clocks go forward on 2026-03-08: 19:30 is UTC-5 on the 7th and UTC-4 on the 9th.
    const created = await mk({
      city: "New York",
      timezone: "America/New_York",
      startTime: "19:30",
      showDates: ["2026-03-07", "2026-03-09"],
    });
    expect((await stored(created.id)).shows).toEqual([
      "2026-03-08T00:30:00.000Z",
      "2026-03-09T23:30:00.000Z",
    ]);
    expect(created.showDates).toEqual(["2026-03-07", "2026-03-09"]);
    expect(created.startTime).toBe("19:30");
  });

  it("refuses a local time that does not exist in the zone, naming the start time", () => {
    const parsed = createEventSchema.safeParse(
      body({
        timezone: "America/New_York",
        startTime: "02:30",
        showDates: ["2026-03-07", "2026-03-08"],
      }),
    );
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues[0].path).toEqual(["startTime"]);
    expect(parsed.error.issues[0].message).toMatch(
      /2026-03-08 02:30 does not exist in America\/New_York/,
    );
  });

  it("needs a source link, a venue and at least one distinct show date", () => {
    const refused = (over: Record<string, unknown>) =>
      createEventSchema.safeParse(body(over)).success === false;
    expect(refused({ sourceUrl: "" })).toBe(true);
    expect(refused({ sourceUrl: "ftp://x.test/a" })).toBe(true);
    expect(refused({ venue: "  " })).toBe(true);
    expect(refused({ showDates: [] })).toBe(true);
    expect(refused({ showDates: ["2026-07-23", "2026-07-23"] })).toBe(true);
    expect(refused({ timezone: "Mars/Olympus" })).toBe(true);
    expect(refused({ startTime: "25:00" })).toBe(true);
  });

  it("refuses a poster that is not in the media library, with a friendly failure", async () => {
    const err = await mk({
      posterId: "20000000-0000-4000-8000-0000000000ff",
    }).catch((e) => e);
    expect(writeFailure(err)).toEqual({
      status: 400,
      error: "The chosen poster no longer exists. Pick another.",
    });
  });
});

describe("updateEvent", () => {
  it("replaces the shows and moves the span to match, in one go", async () => {
    const created = await mk();
    const result = await run((db) =>
      updateEvent(
        db,
        created.id,
        patch({
          showDates: ["2026-08-01", "2026-08-02"],
          startTime: "19:00",
          timezone: "Asia/Seoul",
        }),
      ),
    );
    if (result.status !== "ok") throw new Error(result.status);

    // 19:00 KST is 10:00 UTC; the three old shows are gone.
    expect(await stored(created.id)).toEqual({
      startsAt: "2026-08-01T10:00:00.000Z",
      endsAt: "2026-08-02T10:00:00.000Z",
      shows: ["2026-08-01T10:00:00.000Z", "2026-08-02T10:00:00.000Z"],
    });
    expect(result.event.timezone).toBe("Asia/Seoul");
    expect(result.event.showDates).toEqual(["2026-08-01", "2026-08-02"]);
    expect(result.event.startTime).toBe("19:00");
  });

  it("keeps the shows when only other fields change", async () => {
    const created = await mk();
    const before = await stored(created.id);
    const result = await run((db) =>
      updateEvent(
        db,
        created.id,
        patch({ title: "New title", isCancelled: true, posterId: POSTER }),
      ),
    );
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.event).toMatchObject({
      title: "New title",
      isCancelled: true,
      phase: "cancelled",
      posterId: POSTER,
    });
    expect(await stored(created.id)).toEqual(before);
  });

  it("can clear the optional fields", async () => {
    const created = await mk({
      country: "Japan",
      ticketUrl: "https://example.com/tickets",
      posterId: POSTER,
    });
    const result = await run((db) =>
      updateEvent(
        db,
        created.id,
        patch({ country: "", ticketUrl: "", posterId: null }),
      ),
    );
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.event).toMatchObject({
      country: null,
      ticketUrl: null,
      posterId: null,
      posterUrl: null,
    });
  });

  it("takes the show dates, start time and zone together or not at all", () => {
    expect(patchEventSchema.safeParse({ startTime: "20:00" }).success).toBe(
      false,
    );
    expect(
      patchEventSchema.safeParse({
        showDates: ["2026-08-01"],
        timezone: "Asia/Seoul",
      }).success,
    ).toBe(false);
    expect(patchEventSchema.safeParse({}).success).toBe(false);
  });

  it("answers not_found for an event that is not there", async () => {
    const result = await run((db) =>
      updateEvent(
        db,
        "00000000-0000-4000-8000-000000000000",
        patch({ title: "x" }),
      ),
    );
    expect(result).toEqual({ status: "not_found" });
  });
});

describe("publishing", () => {
  it("publishes an event that has a source link", async () => {
    const created = await mk();
    const result = await run((db) =>
      updateEvent(db, created.id, patch({ status: "published" })),
    );
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.event.status).toBe("published");
  });

  it("is blocked by the database when a published event would have no source, with a friendly failure", async () => {
    // An event saved outside the admin: a draft with no source link.
    await pg.exec(`insert into events (id, title, event_type, starts_at, status)
      values ('40000000-0000-4000-8000-000000000001', 'No source', 'concert', now(), 'draft')`);
    const err = await run((db) =>
      updateEvent(
        db,
        "40000000-0000-4000-8000-000000000001",
        patch({ status: "published" }),
      ),
    ).catch((e) => e);
    expect(writeFailure(err)).toEqual({
      status: 409,
      error: "Add an official source link before publishing this event.",
    });
    const [row] = (
      await pg.query<{ status: string }>(
        "select status from events where id = '40000000-0000-4000-8000-000000000001'",
      )
    ).rows;
    expect(row.status).toBe("draft");
  });
});

describe("listEvents / getEvent", () => {
  it("lists newest first with the phase of each event", async () => {
    await mk({ title: "Past", showDates: ["2020-01-10"] });
    await mk({ title: "Future", showDates: ["2999-01-10", "2999-01-11"] });
    await mk({
      title: "Called off",
      showDates: ["2999-06-01"],
      isCancelled: true,
    });

    const list = await run((db) => listEvents(db));
    expect(list.map((e) => [e.title, e.phase])).toEqual([
      ["Called off", "cancelled"],
      ["Future", "upcoming"],
      ["Past", "past"],
    ]);
    expect(list[1].showDates).toEqual(["2999-01-10", "2999-01-11"]);
  });

  it("gets one event, or null", async () => {
    const created = await mk();
    expect((await run((db) => getEvent(db, created.id)))?.title).toBe(
      "Press Start 2026",
    );
    expect(
      await run((db) => getEvent(db, "00000000-0000-4000-8000-000000000000")),
    ).toBeNull();
  });

  it("shows an event saved without show rows by its own start", async () => {
    await pg.exec(`insert into events (id, title, event_type, starts_at, timezone, status)
      values ('40000000-0000-4000-8000-000000000002', 'Loose', 'concert', '2026-07-23T09:00:00Z', 'Asia/Tokyo', 'draft')`);
    const e = await run((db) =>
      getEvent(db, "40000000-0000-4000-8000-000000000002"),
    );
    expect(e).toMatchObject({
      showDates: ["2026-07-23"],
      startTime: "18:00",
      city: "",
      venue: "",
    });
  });
});

describe("deleteEvent", () => {
  it("deletes a draft and its shows", async () => {
    const created = await mk();
    expect(await run((db) => deleteEvent(db, created.id))).toEqual({
      status: "deleted",
    });
    const shows = await pg.query("select 1 from event_shows");
    expect(shows.rows).toHaveLength(0);
    expect(await run((db) => getEvent(db, created.id))).toBeNull();
  });

  it("deletes an archived event", async () => {
    const created = await mk({ status: "archived" });
    expect((await run((db) => deleteEvent(db, created.id))).status).toBe(
      "deleted",
    );
  });

  it("refuses to delete a published event and keeps it", async () => {
    const created = await mk({ status: "published" });
    expect(await run((db) => deleteEvent(db, created.id))).toEqual({
      status: "published",
    });
    expect(await run((db) => getEvent(db, created.id))).not.toBeNull();
  });

  it("answers not_found for an event that is not there", async () => {
    expect(
      await run((db) =>
        deleteEvent(db, "00000000-0000-4000-8000-000000000000"),
      ),
    ).toEqual({ status: "not_found" });
  });
});

describe("who may write", () => {
  it("a fan cannot create an event (RLS)", async () => {
    await expect(
      withUserOn(pg, "u-fan", (db) => createEvent(db, event())),
    ).rejects.toThrow();
  });
});
