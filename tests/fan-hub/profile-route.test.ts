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
import { ALICE, BOB, ID, seedHub, withUserOn } from "./helpers";

const world = vi.hoisted(() => ({
  user: null as null | { id: string; role: "fan"; isBanned: boolean },
  pg: null as unknown,
  down: false,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => world.user,
  getSessionUserId: async () => world.user?.id ?? null,
}));
vi.mock("@/lib/db/client", () => ({
  withUser: async (id: string | null, fn: (db: Db) => Promise<unknown>) => {
    if (world.down) throw new Error("database is down");
    return withUserOn(world.pg as PGlite, id, fn);
  },
}));

import { PUT } from "@/app/api/fan/profile/route";

let pg: PGlite;
beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedHub(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  world.user = { id: ALICE, role: "fan", isBanned: false };
  world.down = false;
  await pg.exec("delete from fan_profiles");
});
afterEach(() => vi.restoreAllMocks());

const put = (body: unknown) =>
  PUT(
    new Request("http://localhost/api/fan/profile", {
      method: "PUT",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const row = async (user: string) =>
  (
    await pg.query<{
      nickname: string;
      theme_mode: string;
      bias_member_id: string | null;
    }>(
      "select nickname, theme_mode, bias_member_id from fan_profiles where user_id = $1",
      [user],
    )
  ).rows[0];

describe("PUT /api/fan/profile", () => {
  it("asks guests and banned accounts to sign in", async () => {
    world.user = null;
    const guest = await put({ nickname: "Mina" });
    expect(guest.status).toBe(401);
    expect(await guest.json()).toMatchObject({ code: "login_required" });
    world.user = { id: ALICE, role: "fan", isBanned: true };
    expect((await put({ nickname: "Mina" })).status).toBe(401);
    expect(await row(ALICE)).toBeUndefined();
  });

  it("rejects bad bodies with a 400 and writes nothing", async () => {
    const bad: unknown[] = [
      "not json",
      null,
      {},
      { nickname: "" },
      { nickname: "   " },
      { nickname: "a".repeat(31) },
      { nickname: "two\nlines" },
      { nickname: 42 },
      { themeMode: "neon" },
      { biasMemberId: "not-a-uuid" },
      { eraAlbumId: 5 },
    ];
    for (const body of bad) {
      const res = await put(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json()).toMatchObject({ code: "bad_request" });
    }
    expect(await row(ALICE)).toBeUndefined();
  });

  it("creates the profile on the first save, with a trimmed nickname and the day number", async () => {
    const res = await put({
      nickname: "  Mina  ",
      themeMode: "bias",
      biasMemberId: ID.memberA,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { profile } = await res.json();
    expect(profile).toMatchObject({
      nickname: "Mina",
      theme: { mode: "bias", biasId: ID.memberA, eraId: null },
      day: 1,
    });
    expect(await row(ALICE)).toMatchObject({
      nickname: "Mina",
      theme_mode: "bias",
      bias_member_id: ID.memberA,
    });
  });

  it("needs a nickname before a look can be saved", async () => {
    const res = await put({ themeMode: "era", eraAlbumId: ID.albumOld });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: "nickname_required" });
    expect(await row(ALICE)).toBeUndefined();
  });

  it("saves a look change on its own once there is a profile", async () => {
    await put({ nickname: "Mina" });
    const res = await put({ themeMode: "era", eraAlbumId: ID.albumNew });
    expect(res.status).toBe(200);
    expect((await res.json()).profile).toMatchObject({
      nickname: "Mina",
      theme: { mode: "era", eraId: ID.albumNew },
    });
  });

  it("refuses a member or release that is not published", async () => {
    await put({ nickname: "Mina" });
    const member = await put({
      themeMode: "bias",
      biasMemberId: ID.memberDraft,
    });
    expect(member.status).toBe(422);
    expect(await member.json()).toMatchObject({ code: "unknown_member" });
    const album = await put({ eraAlbumId: ID.albumDraft });
    expect(album.status).toBe(422);
    expect(await album.json()).toMatchObject({ code: "unknown_album" });
    expect((await row(ALICE)).bias_member_id).toBeNull();
  });

  it("only ever writes the caller's own row", async () => {
    await put({ nickname: "Mina" });
    world.user = { id: BOB, role: "fan", isBanned: false };
    await put({ nickname: "Bobby" });
    expect((await row(ALICE)).nickname).toBe("Mina");
    expect((await row(BOB)).nickname).toBe("Bobby");
  });

  it("answers 503, without leaking the error, when the database is down", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    world.down = true;
    const res = await put({ nickname: "Mina" });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe("unavailable");
    expect(JSON.stringify(body)).not.toContain("database is down");
    expect(log).toHaveBeenCalled();
  });
});
