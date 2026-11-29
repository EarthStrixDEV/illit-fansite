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
import type { Db } from "@/lib/db/client";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BANNED,
  BOB,
  CARA,
  CD,
  resetLive,
  ROOM,
  seedProfiles,
  seedWorld,
  UNKNOWN,
} from "./helpers";

// Sign-in and the Neon connections are replaced; the routes, the queries and the database (PGlite) are real.
const world = vi.hoisted(() => ({
  user: null as string | null,
  pg: null as unknown,
  /** Every database call fails, like an unreachable Neon. */
  down: false,
}));

vi.mock("@/lib/auth", () => ({
  getSessionUserId: async () => world.user,
}));
vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: async (id: string | null, fn: (db: Db) => Promise<unknown>) => {
      if (world.down) throw new Error("database is down: secret-detail");
      return withUserOn(world.pg as PGlite, id, fn);
    },
  };
});

import { POST as attend } from "@/app/api/fan/live/[id]/attend/route";
import { POST as cheer } from "@/app/api/fan/live/[id]/cheer/route";
import { GET as feed } from "@/app/api/fan/live/[id]/feed/route";
import { POST as heartbeat } from "@/app/api/fan/live/[id]/heartbeat/route";
import { POST as messages } from "@/app/api/fan/live/[id]/messages/route";

let pg: PGlite;
beforeAll(async () => {
  process.env.DATABASE_URL_APP = "postgres://test.invalid/test";
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
  await seedWorld(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await resetLive(pg);
  world.user = ALICE;
  world.down = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const get = (id: string, query = "") =>
  feed(
    new Request(`http://test.local/api/fan/live/${id}/feed${query}`),
    ctx(id),
  );
const post = (
  route: typeof messages,
  id: string,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  route(
    new Request(`http://test.local/api/fan/live/${id}/x`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        host: "test.local",
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    ctx(id),
  );

describe("GET feed", () => {
  it("serves a signed-in fan the chat, the counts and the clock, uncached", async () => {
    await post(messages, ROOM.main, { body: "hello" });
    world.user = BOB;
    const res = await get(ROOM.main);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = await res.json();
    expect(json).toMatchObject({ canRead: true, cheers: 0 });
    expect(json.messages.map((m: { body: string }) => m.body)).toEqual([
      "hello",
    ]);
    expect(typeof json.serverNow).toBe("number");
  });

  it("serves a guest the counts only", async () => {
    await post(messages, ROOM.main, { body: "hello" });
    world.user = null;
    const json = await (await get(ROOM.main)).json();
    expect(json).toMatchObject({ canRead: false, messages: [] });
  });

  it("returns only what is after the cursor", async () => {
    const a = await (await post(messages, ROOM.main, { body: "one" })).json();
    world.user = BOB;
    await post(messages, ROOM.main, { body: "two" });
    const json = await (await get(ROOM.main, `?after=${a.message.id}`)).json();
    expect(json.messages.map((m: { body: string }) => m.body)).toEqual(["two"]);
  });

  it("answers 400 for a bad cursor, 404 for a bad or unknown room", async () => {
    expect((await get(ROOM.main, "?after=abc")).status).toBe(400);
    expect((await get(ROOM.main, "?after=-1")).status).toBe(400);
    expect((await get("not-a-uuid")).status).toBe(404);
    expect((await get(UNKNOWN)).status).toBe(404);
  });

  it("answers 500 with no details when the database is down", async () => {
    world.down = true;
    const res = await get(ROOM.main);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret-detail");
  });

  it("answers 503 with no database configured in dev", async () => {
    const saved = process.env.DATABASE_URL_APP;
    delete process.env.DATABASE_URL_APP;
    try {
      expect((await get(ROOM.main)).status).toBe(503);
    } finally {
      process.env.DATABASE_URL_APP = saved;
    }
  });
});

describe("POST heartbeat", () => {
  it("records a guest by anonymous id and answers the online count", async () => {
    world.user = null;
    const res = await post(heartbeat, ROOM.main, { anonId: "anon-route-0001" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ online: 1 });
  });

  it("records a signed-in fan by user id and ignores a sent anonymous id", async () => {
    const res = await post(heartbeat, ROOM.main, { anonId: "anon-route-0002" });
    expect(await res.json()).toEqual({ online: 1 });
    const rows = await pg.query("select user_id, anon_id from live_presence");
    expect(rows.rows).toEqual([{ user_id: ALICE, anon_id: null }]);
  });

  it("needs a valid anonymous id from a guest", async () => {
    world.user = null;
    expect((await post(heartbeat, ROOM.main, {})).status).toBe(400);
    expect((await post(heartbeat, ROOM.main, { anonId: "x" })).status).toBe(
      400,
    );
    expect((await post(heartbeat, ROOM.main, "not json")).status).toBe(400);
  });

  it("allows one beat per 5 seconds per identity", async () => {
    world.user = null;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-25T00:00:00Z"));
    const beat = () =>
      post(heartbeat, ROOM.main, { anonId: "anon-route-0003" });
    expect((await beat()).status).toBe(200);
    expect((await beat()).status).toBe(429);
    vi.setSystemTime(new Date("2026-03-25T00:00:06Z"));
    expect((await beat()).status).toBe(200);
  });

  it("refuses a foreign page and a non-JSON body", async () => {
    world.user = null;
    const body = { anonId: "anon-route-0004" };
    expect(
      (
        await post(heartbeat, ROOM.main, body, {
          origin: "https://evil.example",
        })
      ).status,
    ).toBe(403);
    expect(
      (await post(heartbeat, ROOM.main, body, { "content-type": "text/plain" }))
        .status,
    ).toBe(415);
    expect(
      (await post(heartbeat, ROOM.main, body, { origin: "http://test.local" }))
        .status,
    ).toBe(200);
  });

  it("answers 404 for an unknown room", async () => {
    expect((await post(heartbeat, UNKNOWN, {})).status).toBe(404);
  });
});

describe("POST messages", () => {
  it("sends a message and answers it with the display name", async () => {
    const res = await post(messages, ROOM.main, { body: "  hello  " });
    expect(res.status).toBe(201);
    expect((await res.json()).message).toMatchObject({
      body: "hello",
      name: "Alice Sample",
    });
  });

  it("answers 401 to a guest and 400 to a bad body", async () => {
    world.user = null;
    expect((await post(messages, ROOM.main, { body: "hi" })).status).toBe(401);
    world.user = ALICE;
    expect((await post(messages, ROOM.main, { body: "" })).status).toBe(400);
    expect((await post(messages, ROOM.main, { body: "   " })).status).toBe(400);
    expect(
      (await post(messages, ROOM.main, { body: "x".repeat(201) })).status,
    ).toBe(400);
    expect(
      (await post(messages, ROOM.main, { text: "wrong field" })).status,
    ).toBe(400);
  });

  it("answers 429 with the slow-mode seconds on the second message", async () => {
    expect((await post(messages, ROOM.main, { body: "one" })).status).toBe(201);
    const res = await post(messages, ROOM.main, { body: "two" });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "slow_mode", slowModeSec: 60 });
  });

  it("answers 403 outside the room window and for a banned fan", async () => {
    expect(
      await (await post(messages, ROOM.closed, { body: "late" })).json(),
    ).toEqual({ error: "closed" });
    expect((await post(messages, ROOM.before, { body: "early" })).status).toBe(
      403,
    );
    world.user = BANNED;
    expect(
      await (await post(messages, ROOM.main, { body: "hi" })).json(),
    ).toEqual({ error: "not_allowed" });
  });
});

describe("POST cheer", () => {
  it("adds a cheer and answers the total", async () => {
    expect(await (await post(cheer, ROOM.main, {})).json()).toEqual({
      cheers: 1,
    });
    world.user = BOB;
    expect(await (await post(cheer, ROOM.main, {})).json()).toEqual({
      cheers: 2,
    });
  });

  it("answers 401 to a guest and 403 when the room is not open", async () => {
    world.user = null;
    expect((await post(cheer, ROOM.main, {})).status).toBe(401);
    world.user = ALICE;
    expect((await post(cheer, ROOM.closed, {})).status).toBe(403);
  });

  it("allows 5 cheers a second per user and then answers 429", async () => {
    // the database clock follows the faked Date, so stay inside the real room window
    const t0 = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(t0);
    world.user = CARA; // a fan no earlier test cheered with (the limiter is per user)
    for (let i = 0; i < 5; i++)
      expect((await post(cheer, ROOM.main, {})).status).toBe(200);
    expect((await post(cheer, ROOM.main, {})).status).toBe(429);
    world.user = BOB; // not shared between fans
    expect((await post(cheer, ROOM.main, {})).status).toBe(200);
    world.user = CARA; // a fan no earlier test cheered with (the limiter is per user)
    vi.setSystemTime(t0 + 1_100);
    expect((await post(cheer, ROOM.main, {})).status).toBe(200);
    const rows = await pg.query<{ cheers: string }>(
      "select cheers from live_rooms where id = $1",
      [ROOM.main],
    );
    expect(Number(rows.rows[0].cheers)).toBe(7);
  });
});

describe("POST attend", () => {
  it("logs attendance once the countdown reached zero", async () => {
    expect(await (await post(attend, ROOM.past, {})).json()).toEqual({
      logged: true,
    });
    const rows = await pg.query(
      "select kind, ref_id from fan_activity where user_id = $1",
      [ALICE],
    );
    expect(rows.rows).toEqual([{ kind: "live_attend", ref_id: CD.past }]);
  });

  it("does not log it too early", async () => {
    expect(await (await post(attend, ROOM.main, {})).json()).toEqual({
      logged: false,
    });
    expect((await pg.query("select 1 from fan_activity")).rows).toEqual([]);
  });

  it("answers 401 to a guest", async () => {
    world.user = null;
    expect((await post(attend, ROOM.past, {})).status).toBe(401);
  });
});
