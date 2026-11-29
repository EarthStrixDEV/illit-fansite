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
import { ALICE, BANNED, BOB, seedHub, withUserOn } from "./helpers";

const world = vi.hoisted(() => ({
  pg: null as unknown,
  /** Every database call fails, like an unreachable Neon. */
  down: false,
}));

vi.mock("@/lib/db/client", () => ({
  withUser: async (id: string | null, fn: (db: Db) => Promise<unknown>) => {
    if (world.down) throw new Error("database is down");
    return withUserOn(world.pg as PGlite, id, fn);
  },
}));

import { loadViewer } from "@/lib/fan/hub-viewer";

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
  world.down = false;
  await pg.exec("delete from fan_activity; delete from fan_profiles");
});
afterEach(() => vi.restoreAllMocks());

const logins = async (user: string) =>
  (
    await pg.query(
      "select 1 from fan_activity where user_id = $1 and kind = 'login'",
      [user],
    )
  ).rows.length;

const NOW = Date.parse("2026-03-10T05:00:00Z");

describe("loadViewer", () => {
  it("is a guest without a user, and touches nothing", async () => {
    const r = await loadViewer(null, NOW);
    expect(r.viewer).toEqual({ kind: "guest" });
    expect(r.theme).toEqual({ mode: "era", biasId: null, eraId: null });
  });

  it("asks a signed-in fan with no profile for a nickname, and still logs the login", async () => {
    const r = await loadViewer(ALICE, NOW);
    expect(r.viewer).toEqual({ kind: "new" });
    expect(await logins(ALICE)).toBe(1);
  });

  it("welcomes back a fan with a profile, with their day number and saved look", async () => {
    await pg.exec(
      `insert into fan_profiles (user_id, nickname, theme_mode, joined_fandom_at)
       values ('${ALICE}', 'Mina', 'bias', '2026-03-01')`,
    );
    const r = await loadViewer(ALICE, NOW);
    expect(r.viewer).toEqual({ kind: "member", nickname: "Mina", day: 10 });
    expect(r.theme.mode).toBe("bias");
  });

  it("logs the daily login once, however often the hub is opened", async () => {
    await loadViewer(BOB, NOW);
    await loadViewer(BOB, NOW);
    await loadViewer(BOB, NOW);
    expect(await logins(BOB)).toBe(1);
    expect(await logins(ALICE)).toBe(0);
  });

  it("still shows the profile when the login log is refused", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await pg.exec(
      `insert into fan_profiles (user_id, nickname) values ('${BANNED}', 'Banned')`,
    );
    const r = await loadViewer(BANNED, NOW);
    expect(r.viewer).toMatchObject({ kind: "member", nickname: "Banned" });
    expect(await logins(BANNED)).toBe(0);
    expect(log).toHaveBeenCalledOnce();
  });

  it("answers `error`, never `new`, when the profile cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    world.down = true;
    const r = await loadViewer(ALICE, NOW);
    expect(r.viewer).toEqual({ kind: "error" });
    expect(log).toHaveBeenCalled();
  });
});
