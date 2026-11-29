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
  LAMP,
  RUG,
  logLogin,
  seedItems,
  seedProfiles,
  withUserOn,
} from "./helpers";

// Sign-in and the Neon connection are replaced; the route, the queries, the SQL and RLS are real.
const world = vi.hoisted(() => ({
  user: null as null | { id: string; role: "fan"; isBanned: boolean },
  pg: null as unknown,
  down: false,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => world.user,
}));
vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: async (
      userId: string | null,
      fn: (db: Db) => Promise<unknown>,
    ) => {
      if (world.down) throw new Error("database is down");
      return withUserOn(world.pg as PGlite, userId, fn);
    },
  };
});

import { PATCH } from "@/app/api/fan/room/route";
import { readMyRoom } from "@/lib/fan/room-queries";

let pg: PGlite;
const spot = { x: 1, y: 0, z: -1, rot: 90 };

const patch = (body: unknown) =>
  PATCH(
    new Request("http://localhost/api/fan/room", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const stateOf = async (user: string, item: string) =>
  (await withUserOn(pg, user, (db) => readMyRoom(db, user))).items.find(
    (i) => i.id === item,
  )!;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("delete from fan_room_items; delete from fan_activity");
  await seedItems(pg);
  await logLogin(pg, ALICE);
  world.user = { id: ALICE, role: "fan", isBanned: false };
  world.down = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("PATCH /api/fan/room", () => {
  it("places an unlocked item and the spot is stored", async () => {
    const res = await patch({ itemId: RUG, placed: true, placement: spot });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, itemId: RUG, placed: true });
    const rug = await stateOf(ALICE, RUG);
    expect(rug.placed).toBe(true);
    expect(rug.placement).toEqual(spot);
  });

  it("removes it again without needing a spot, and keeps the stored one", async () => {
    await patch({ itemId: RUG, placed: true, placement: spot });
    const res = await patch({ itemId: RUG, placed: false });
    expect(res.status).toBe(200);
    const rug = await stateOf(ALICE, RUG);
    expect(rug.placed).toBe(false);
    expect(rug.placement).toEqual(spot);
  });

  it("answers 401 to a guest and 403 to a banned account, changing nothing", async () => {
    world.user = null;
    const guest = await patch({ itemId: RUG, placed: true, placement: spot });
    expect(guest.status).toBe(401);
    expect((await guest.json()).code).toBe("login_required");

    world.user = { id: BANNED, role: "fan", isBanned: true };
    expect(
      (await patch({ itemId: RUG, placed: true, placement: spot })).status,
    ).toBe(403);
    expect((await stateOf(ALICE, RUG)).placed).toBe(false);
  });

  it.each([
    [
      "a spot outside the room",
      { itemId: RUG, placed: true, placement: { x: 4, y: 0, z: 0, rot: 0 } },
    ],
    [
      "a spot with a missing field",
      { itemId: RUG, placed: true, placement: { x: 0, y: 0, z: 0 } },
    ],
    ["placing without a spot", { itemId: RUG, placed: true }],
    [
      "an id that is not a uuid",
      { itemId: "nope", placed: true, placement: spot },
    ],
    ["no `placed` flag", { itemId: RUG, placement: spot }],
    ["a string for `placed`", { itemId: RUG, placed: "yes", placement: spot }],
    ["not an object", "[]"],
    ["not JSON", "{oops"],
  ])("answers 400 to %s, changing nothing", async (_name, body) => {
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("bad_request");
    expect((await stateOf(ALICE, RUG)).placed).toBe(false);
  });

  it("answers 404 for an item that is still locked", async () => {
    const res = await patch({ itemId: LAMP, placed: true, placement: spot });
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("not_unlocked");
    expect((await stateOf(ALICE, LAMP)).placed).toBe(false);
  });

  it("answers 404 for an unknown id", async () => {
    const res = await patch({
      itemId: "00000000-0000-4000-8000-0000000fffff",
      placed: true,
      placement: spot,
    });
    expect(res.status).toBe(404);
  });

  it("cannot reach another fan's item", async () => {
    world.user = { id: BOB, role: "fan", isBanned: false };
    const res = await patch({ itemId: RUG, placed: true, placement: spot });
    expect(res.status).toBe(404);
    expect((await stateOf(ALICE, RUG)).placed).toBe(false);
  });

  it("answers 503 when the database is down, without leaking the error", async () => {
    world.down = true;
    const res = await patch({ itemId: RUG, placed: true, placement: spot });
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toMatch(/database is down/);
  });
});
