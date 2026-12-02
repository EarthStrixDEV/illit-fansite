import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  countLettersDue,
  purgeOldPresence,
  WINDOW_MINUTES,
} from "@/lib/fan/capsule-cron";
import { createMigratedDb } from "../db/helpers";
import { ALICE, BOB, ownerDb, ownerLetter, seedProfiles } from "./helpers";

const world = vi.hoisted(() => ({ pg: null as unknown, down: false }));

vi.mock("@/lib/db/client", async () => {
  const { ownerDb } = await import("./helpers");
  return {
    adminDb: () => {
      if (world.down) throw new Error("database is down: postgres://secret");
      return ownerDb(world.pg as PGlite);
    },
  };
});

import { GET } from "@/app/api/cron/unlock-capsules/route";

let pg: PGlite;
const ROOM = "c0000000-0000-4000-8000-000000000001";
const COUNTDOWN = "c0000000-0000-4000-8000-000000000002";
/** The run's moment: 00:00 KST on Mar 25 is 15:00 UTC the day before; the daily run fires a few seconds after. */
const RUN = new Date("2030-03-24T15:00:05Z");
const minutesBefore = (m: number) =>
  new Date(RUN.getTime() - m * 60_000).toISOString();

const call = (auth?: string) =>
  GET(
    new Request("http://localhost/api/cron/unlock-capsules", {
      headers: auth ? { authorization: auth } : {},
    }),
  );

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
  await pg.exec(`
    insert into countdowns (id, title, kind, target_at, status) values ('${COUNTDOWN}', 'Sample countdown', 'release', now() + interval '1 day', 'draft');
    insert into live_rooms (id, countdown_id, opens_at, closes_at) values ('${ROOM}', '${COUNTDOWN}', now(), now() + interval '1 hour');
  `);
});
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("delete from capsule_letters; delete from live_presence");
  world.down = false;
  vi.stubEnv("CRON_SECRET", "s3cret");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(RUN);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("countLettersDue", () => {
  it("counts the letters that opened within the last window, and only those", async () => {
    await ownerLetter(pg, { user: ALICE, openAt: minutesBefore(0.08) }); // opened 5 seconds ago
    await ownerLetter(pg, { user: ALICE, openAt: minutesBefore(45) });
    await ownerLetter(pg, { user: BOB, openAt: minutesBefore(59) });
    await ownerLetter(pg, { user: BOB, openAt: minutesBefore(61) }); // the run before this one has it
    await ownerLetter(pg, { user: BOB, openAt: minutesBefore(600) });
    await ownerLetter(pg, {
      user: BOB,
      openAt: new Date(RUN.getTime() + 10 * 60_000).toISOString(),
    }); // still sealed

    expect(await countLettersDue(ownerDb(pg), RUN, 60)).toBe(3);
    expect(await countLettersDue(ownerDb(pg), RUN, 180)).toBe(4);
    expect(await countLettersDue(ownerDb(pg), RUN)).toBe(5); // default window: the last 24 hours
    expect(WINDOW_MINUTES).toBe(1440);
  });

  it("finds a letter in exactly one of two consecutive daily runs", async () => {
    // The window is (now - 24 h, now]: a letter due exactly on a run's minute belongs to that run only.
    await ownerLetter(pg, {
      user: ALICE,
      openAt: new Date("2030-03-24T15:00:00Z").toISOString(),
    });
    const run = (iso: string) => countLettersDue(ownerDb(pg), new Date(iso));
    expect(await run("2030-03-24T00:00:00Z")).toBe(0); // still sealed
    expect(await run("2030-03-25T00:00:00Z")).toBe(1);
    expect(await run("2030-03-25T00:00:04Z")).toBe(1); // the cron fires a few seconds late: still inside
    expect(await run("2030-03-26T00:00:00Z")).toBe(0); // the next run does not count it again
  });
});

describe("purgeOldPresence", () => {
  it("deletes presence rows older than a day, keeps fresh ones, and is safe to rerun", async () => {
    const seen = (anon: string, at: string) =>
      pg.query(
        "insert into live_presence (room_id, anon_id, seen_at) values ($1, $2, $3)",
        [ROOM, anon, at],
      );
    await seen("old", new Date(RUN.getTime() - 2 * 86_400_000).toISOString());
    await seen(
      "just-over",
      new Date(RUN.getTime() - 86_400_000 - 1000).toISOString(),
    );
    await seen(
      "recent",
      new Date(RUN.getTime() - 23 * 3_600_000).toISOString(),
    );
    await seen("now", RUN.toISOString());

    expect(await purgeOldPresence(ownerDb(pg), RUN)).toBe(2);
    const left = (
      await pg.query<{ anon_id: string }>(
        "select anon_id from live_presence order by anon_id",
      )
    ).rows.map((r) => r.anon_id);
    expect(left).toEqual(["now", "recent"]);
    expect(await purgeOldPresence(ownerDb(pg), RUN)).toBe(0);
  });
});

describe("GET /api/cron/unlock-capsules", () => {
  it("answers 500 when CRON_SECRET is not configured, 401 for a missing or wrong token", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer s3cret")).status).toBe(500);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer nope")).status).toBe(401);
    expect((await call("s3cret")).status).toBe(401);
  });

  it("touches nothing without the secret", async () => {
    await pg.query(
      "insert into live_presence (room_id, anon_id, seen_at) values ($1, 'stale', $2)",
      [ROOM, new Date(RUN.getTime() - 3 * 86_400_000).toISOString()],
    );
    await call("Bearer nope");
    expect((await pg.query("select 1 from live_presence")).rows).toHaveLength(
      1,
    );
  });

  it("reports the letters that just opened, and notifies nobody (no channel exists)", async () => {
    vi.setSystemTime(new Date("2030-03-24T10:00:05Z")); // not 00:00 UTC
    await ownerLetter(pg, { user: ALICE, openAt: "2030-03-24T09:30:00Z" });
    await ownerLetter(pg, { user: BOB, openAt: "2030-03-23T08:30:00Z" }); // an earlier run's
    await pg.query(
      "insert into live_presence (room_id, anon_id, seen_at) values ($1, 'stale', $2)",
      [ROOM, "2030-03-20T00:00:00Z"],
    );

    const res = await call("Bearer s3cret");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      notified: 0,
      due: 1,
      windowMinutes: 1440,
      presencePurged: null,
    });
    expect((await pg.query("select 1 from live_presence")).rows).toHaveLength(
      1,
    ); // not midnight UTC: left alone
  });

  it("also deletes stale presence rows at the 00:00 UTC run", async () => {
    vi.setSystemTime(new Date("2030-03-25T00:00:03Z"));
    await pg.query(
      "insert into live_presence (room_id, anon_id, seen_at) values ($1, 'stale', $2)",
      [ROOM, "2030-03-20T00:00:00Z"],
    );
    await pg.query(
      "insert into live_presence (room_id, anon_id, seen_at) values ($1, 'fresh', $2)",
      [ROOM, "2030-03-24T20:00:00Z"],
    );
    const body = await (await call("Bearer s3cret")).json();
    expect(body).toMatchObject({ due: 0, presencePurged: 1 });
    expect((await pg.query("select anon_id from live_presence")).rows).toEqual([
      { anon_id: "fresh" },
    ]);
  });

  it("answers 500 without leaking details when the database fails", async () => {
    world.down = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call("Bearer s3cret");
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
});
