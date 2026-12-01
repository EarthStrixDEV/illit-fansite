// "Start time not known yet": the form, the input rules and the saved flag in the admin Schedule.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  emptyDraft,
  firstShow,
  isDirty,
  newDateRow,
  toBody,
  toDraft,
  validate,
  type EventDraft,
} from "@/components/admin/schedule/draft";
import {
  createEvent,
  getEvent,
  listEvents,
  updateEvent,
} from "@/lib/schedule/admin-queries";
import {
  createEventSchema,
  patchEventSchema,
} from "@/lib/schedule/admin-schema";
import { createMigratedDb } from "../db/helpers";
import { EDITOR, seedBasics, withUserOn } from "./helpers";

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
  title: "Day Only Stop",
  eventType: "concert",
  city: "Tokyo",
  venue: "Toyota Arena Tokyo",
  showDates: ["2026-07-23", "2026-07-25"],
  timezone: "Asia/Tokyo",
  sourceUrl: "https://example.com/notice/1",
  ...over,
});
const mk = (over: Record<string, unknown> = {}) =>
  run((db) => createEvent(db, createEventSchema.parse(body(over))));

async function stored(id: string) {
  const e = await pg.query<{ time_unknown: boolean; starts_at: Date }>(
    "select time_unknown, starts_at from events where id = $1",
    [id],
  );
  const s = await pg.query<{ starts_at: Date }>(
    "select starts_at from event_shows where event_id = $1 order by starts_at",
    [id],
  );
  return {
    timeUnknown: e.rows[0].time_unknown,
    startsAt: e.rows[0].starts_at.toISOString(),
    shows: s.rows.map((r) => r.starts_at.toISOString()),
  };
}

describe("create and patch rules", () => {
  it("a time-unknown event needs no start time and is saved at the 18:00 placeholder", async () => {
    const created = await mk({ timeUnknown: true });
    expect(created).toMatchObject({ timeUnknown: true, startTime: "" });
    // 18:00 JST is 09:00 UTC on each date.
    expect(await stored(created.id)).toEqual({
      timeUnknown: true,
      startsAt: "2026-07-23T09:00:00.000Z",
      shows: ["2026-07-23T09:00:00.000Z", "2026-07-25T09:00:00.000Z"],
    });
  });

  it("an event without the flag still needs a start time, and has the flag off", async () => {
    const missing = createEventSchema.safeParse(body());
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]).toMatchObject({
      path: ["startTime"],
      message: "Start time is required",
    });

    const created = await mk({ startTime: "19:30" });
    expect(created).toMatchObject({ timeUnknown: false, startTime: "19:30" });
    expect((await stored(created.id)).timeUnknown).toBe(false);
  });

  it("refuses a start time together with 'not known yet'", () => {
    const both = createEventSchema.safeParse(
      body({ timeUnknown: true, startTime: "19:30" }),
    );
    expect(both.success).toBe(false);
    expect(both.error?.issues[0].path).toEqual(["startTime"]);
  });

  it("a time sent without the flag clears it (the event now has its time)", async () => {
    const created = await mk({ timeUnknown: true });
    const result = await run((db) =>
      updateEvent(
        db,
        created.id,
        patchEventSchema.parse({
          showDates: ["2026-07-23", "2026-07-25"],
          startTime: "19:30",
          timezone: "Asia/Tokyo",
        }),
      ),
    );
    expect(result.status).toBe("ok");
    expect(await stored(created.id)).toEqual({
      timeUnknown: false,
      startsAt: "2026-07-23T10:30:00.000Z",
      shows: ["2026-07-23T10:30:00.000Z", "2026-07-25T10:30:00.000Z"],
    });
    expect((await run((db) => getEvent(db, created.id)))?.startTime).toBe(
      "19:30",
    );
  });

  it("can set the flag on an event that had a time, and the time is no longer given back", async () => {
    const created = await mk({ startTime: "19:30" });
    await run((db) =>
      updateEvent(
        db,
        created.id,
        patchEventSchema.parse({
          showDates: ["2026-07-23"],
          timeUnknown: true,
          timezone: "Asia/Tokyo",
        }),
      ),
    );
    const [listed] = await run((db) => listEvents(db, created.id));
    expect(listed).toMatchObject({ timeUnknown: true, startTime: "" });
    expect((await stored(created.id)).shows).toEqual([
      "2026-07-23T09:00:00.000Z",
    ]);
  });

  it("a patch that does not touch the shows leaves the flag alone", async () => {
    const created = await mk({ timeUnknown: true });
    await run((db) =>
      updateEvent(db, created.id, patchEventSchema.parse({ title: "Renamed" })),
    );
    expect((await stored(created.id)).timeUnknown).toBe(true);
  });

  it("takes the flag together with the dates and zone, and never 'known' without a time", () => {
    const ok = (v: Record<string, unknown>) =>
      patchEventSchema.safeParse(v).success;
    const days = { showDates: ["2026-07-23"], timezone: "Asia/Tokyo" };
    expect(ok({ ...days, timeUnknown: true })).toBe(true);
    expect(ok({ ...days, startTime: "19:30" })).toBe(true);
    expect(ok({ ...days, startTime: "19:30", timeUnknown: false })).toBe(true);
    expect(ok({ timeUnknown: true })).toBe(false);
    expect(ok({ showDates: days.showDates, timeUnknown: true })).toBe(false);
    expect(ok({ ...days, timeUnknown: false })).toBe(false);
    expect(ok({ timeUnknown: false })).toBe(false);
    expect(ok({ ...days, timeUnknown: true, startTime: "19:30" })).toBe(false);
  });
});

describe("the form draft", () => {
  const filled = (over: Partial<EventDraft> = {}): EventDraft => ({
    ...emptyDraft(),
    title: "Day Only Stop",
    city: "Tokyo",
    venue: "Toyota Arena Tokyo",
    dates: [newDateRow("2026-07-23")],
    sourceUrl: "https://example.com/notice/1",
    ...over,
  });

  it("does not ask for a start time while 'not known yet' is ticked", () => {
    expect(validate(filled()).missing).toEqual(["start time"]);
    expect(validate(filled({ timeUnknown: true })).missing).toEqual([]);
    // A malformed time left in the disabled field does not block saving.
    const stale = validate(filled({ timeUnknown: true, startTime: "6pm" }));
    expect(stale.missing).toEqual([]);
    expect(stale.errors.any).toBe(false);
  });

  it("sends no start time with the flag, and the time without it", () => {
    const unknown = toBody(filled({ timeUnknown: true, startTime: "19:30" }));
    expect(unknown.timeUnknown).toBe(true);
    expect(JSON.parse(JSON.stringify(unknown))).not.toHaveProperty("startTime");
    // The body the form builds is one the API accepts.
    expect(createEventSchema.safeParse(unknown).success).toBe(true);

    const known = toBody(filled({ startTime: "19:30" }));
    expect(known).toMatchObject({ timeUnknown: false, startTime: "19:30" });
    expect(createEventSchema.safeParse(known).success).toBe(true);
  });

  it("has no preview time while the time is unknown, and ticking the box is a change", () => {
    const known = filled({ startTime: "19:30" });
    expect(firstShow(known)).not.toBeNull();
    expect(firstShow({ ...known, timeUnknown: true })).toBeNull();
    expect(isDirty({ ...known, timeUnknown: true }, known)).toBe(true);
  });

  it("opens a saved time-unknown event with the box ticked and the time empty", async () => {
    const created = await mk({ timeUnknown: true });
    const draft = toDraft(created);
    expect(draft).toMatchObject({ timeUnknown: true, startTime: "" });
    expect(validate(draft).missing).toEqual([]);
  });
});
