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
import { ALICE, BANNED, BOB, seedProfiles } from "./helpers";

// --- mocks: sign-in, the Neon connections and the settings cache are replaced; route, queries and the database are real ---
const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "fan";
    isBanned: boolean;
    name: string | null;
  },
  pg: null as unknown,
  down: false,
  /** Runs right before the database call: the clock can move between computing open_at and inserting. */
  beforeDb: null as null | (() => void),
  debut: "2024-03-25",
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => world.user,
  getSessionUserId: async () => world.user?.id ?? null,
}));
vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: async (id: string | null, fn: (db: Db) => Promise<unknown>) => {
      if (world.down) throw new Error("database is down: postgres://secret");
      world.beforeDb?.();
      return withUserOn(world.pg as PGlite, id, fn);
    },
  };
});
vi.mock("@/lib/settings/public", () => ({
  getPublicSettings: async () => ({
    fandom: { name: "GLLIT", color: "#FF8CC0", debut_date: world.debut },
  }),
}));

import { POST } from "@/app/api/fan/capsule/route";

let pg: PGlite;
const post = (body: unknown, raw?: string) =>
  POST(
    new Request("http://localhost/api/fan/capsule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw ?? JSON.stringify(body),
    }),
  );
const valid = {
  toKind: "group",
  paper: "blush",
  body: "see you then",
  fanbookOptIn: true,
};
const rows = async () =>
  (
    await pg.query<{
      user_id: string;
      to_kind: string;
      paper: string;
      body: string;
      open_at: string;
      fanbook_opt_in: boolean;
    }>("select * from capsule_letters order by created_at")
  ).rows;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
});
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("delete from capsule_letters");
  world.user = {
    id: ALICE,
    role: "fan",
    isBanned: false,
    name: "Alice Sample",
  };
  world.down = false;
  world.beforeDb = null;
  world.debut = "2024-03-25";
  // Only Date is faked: PGlite keeps its timers. Far enough ahead that the opening day is still in the database's future.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2040-01-10T05:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("POST /api/fan/capsule", () => {
  it("seals the letter until the next Mar 25, 00:00 KST, and says when", async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      ok: true,
      openAt: "2040-03-24T15:00:00.000Z",
    });

    const [row] = await rows();
    expect(row).toMatchObject({
      user_id: ALICE,
      to_kind: "group",
      paper: "blush",
      body: "see you then",
      fanbook_opt_in: true,
    });
    expect(new Date(row.open_at).toISOString()).toBe(
      "2040-03-24T15:00:00.000Z",
    );
  });

  it("moves to next year once the anniversary midnight has passed", async () => {
    vi.setSystemTime(new Date("2040-03-24T15:00:00Z")); // exactly 00:00 KST on Mar 25
    expect(await (await post(valid)).json()).toMatchObject({
      openAt: "2041-03-24T15:00:00.000Z",
    });
    vi.setSystemTime(new Date("2040-03-24T14:59:59Z")); // one second before
    expect(await (await post(valid)).json()).toMatchObject({
      openAt: "2040-03-24T15:00:00.000Z",
    });
  });

  it("follows the debut date from the settings", async () => {
    world.debut = "2024-08-01";
    expect(await (await post(valid)).json()).toMatchObject({
      openAt: "2040-07-31T15:00:00.000Z",
    });
  });

  it("ignores any open date the browser sends", async () => {
    await post({
      ...valid,
      openAt: "2020-01-01T00:00:00Z",
      open_at: "2020-01-01T00:00:00Z",
      userId: BOB,
    });
    const [row] = await rows();
    expect(new Date(row.open_at).toISOString()).toBe(
      "2040-03-24T15:00:00.000Z",
    );
    expect(row.user_id).toBe(ALICE);
  });

  it("keeps the fan book opt-in for the group only, and one line-break style", async () => {
    await post({
      ...valid,
      toKind: "self",
      fanbookOptIn: true,
      body: "line one\r\nline two",
    });
    const [row] = await rows();
    expect(row.fanbook_opt_in).toBe(false);
    expect(row.body).toBe("line one\nline two");
  });

  it("answers 401 to a guest and a banned fan without writing anything", async () => {
    world.user = null;
    expect((await post(valid)).status).toBe(401);
    world.user = { id: BANNED, role: "fan", isBanned: true, name: null };
    expect((await post(valid)).status).toBe(401);
    expect(await rows()).toEqual([]);
  });

  it("answers 400 with a readable message for an empty, blank, too long or malformed letter", async () => {
    for (const body of ["", "   \n  ", "x".repeat(1001)]) {
      const res = await post({ ...valid, body });
      expect(res.status).toBe(400);
      const { error } = await res.json();
      expect(typeof error).toBe("string");
      expect(error).toMatch(body.length > 1000 ? /1,000/ : /few words/);
    }
    expect((await post({ ...valid, paper: "neon" })).status).toBe(400);
    expect((await post({ ...valid, toKind: "everyone" })).status).toBe(400);
    expect((await post({ ...valid, fanbookOptIn: "yes" })).status).toBe(400);
    expect((await post(null, "not json")).status).toBe(400);
    expect(await rows()).toEqual([]);
  });

  it("accepts exactly 1,000 characters", async () => {
    expect((await post({ ...valid, body: "y".repeat(1000) })).status).toBe(200);
  });

  it("answers 503 without leaking details when the database is down", async () => {
    world.down = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(valid);
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });

  it("maps a rule the database enforces to its HTTP answer (open_at must be in the future)", async () => {
    // PGlite reads the faked clock too. Moving it past the opening day between the route's computation and the insert
    // makes `open_at > now()` fail, as it would for a request that stalled across the midnight.
    world.beforeDb = () => vi.setSystemTime(new Date("2040-03-25T00:00:00Z"));
    const res = await post(valid);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "not_allowed" });
    expect(await rows()).toEqual([]);
  });
});
