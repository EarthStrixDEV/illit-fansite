import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db/client";
import { createMigratedDb } from "../db/helpers";
import { ALICE, BOB, FUTURE, ownerLetter, seedProfiles } from "./helpers";

const world = vi.hoisted(() => ({ pg: null as unknown }));

vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: (id: string | null, fn: (db: Db) => Promise<unknown>) =>
      withUserOn(world.pg as PGlite, id, fn),
  };
});
vi.mock("@/lib/settings/public", () => ({
  getPublicSettings: async () => ({
    fandom: { name: "GLLIT", color: "#FF8CC0", debut_date: "2024-03-25" },
  }),
}));

import { loadCapsulePage } from "@/lib/fan/capsule-page";

let pg: PGlite;
// 2027-01-10 12:00 KST: 73.5 days before the 3rd anniversary opens, which reads as 74 days.
const NOW = new Date("2027-01-10T03:00:00Z");

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
  await ownerLetter(pg, {
    user: ALICE,
    toKind: "group",
    body: "an opened letter",
    openAt: "2026-03-24T15:00:00Z",
    createdAt: "2025-12-31T18:30:00Z",
  });
  await ownerLetter(pg, {
    user: ALICE,
    toKind: "self",
    body: "still sealed",
    openAt: FUTURE.toISOString(),
    createdAt: "2026-11-01T00:00:00Z",
  });
  await ownerLetter(pg, {
    user: BOB,
    toKind: "group",
    body: "bob's",
    openAt: FUTURE.toISOString(),
    fanbook: true,
  });
});
afterAll(async () => {
  await pg.close();
});

describe("loadCapsulePage", () => {
  it("builds the page: next opening day, days left, shelf and opened letters", async () => {
    const data = await loadCapsulePage(ALICE, "Alice Sample", NOW);
    expect(data).toMatchObject({
      nickname: "Alice Sample", // no fan profile yet: the account name
      anniversary: "3rd",
      openLabel: "Mar 25, 2027",
      whenText:
        "00:00 KST on Mar 25, 2027, which is Mar 24, 2027, 22:00 in Thailand (ICT)",
      daysLeft: 74,
      fandomCount: 1,
    });
    // shelf: newest first, with Locked or Opened decided by the clock; sealed dates are Thai calendar days
    expect(data.shelf.map((l) => [l.toKind, l.locked, l.sealedOn])).toEqual([
      ["self", true, "Nov 1, 2026"],
      ["group", false, "Jan 1, 2026"], // 18:30 UTC on Dec 31 is already Jan 1 in Bangkok
    ]);
    expect(data.opened).toEqual([
      {
        id: expect.any(String),
        toKind: "group",
        paper: "sky",
        body: "an opened letter",
        sealedOn: "Jan 1, 2026",
        openedOn: "Mar 25, 2026",
      },
    ]);
    // the sealed letter's text is nowhere in the page data
    expect(JSON.stringify(data)).not.toContain("still sealed");
  });

  it("uses the fan's nickname when there is one, and 'Fan' as the last resort", async () => {
    await pg.query(
      "insert into fan_profiles (user_id, nickname) values ($1, 'Sample Nick')",
      [ALICE],
    );
    expect((await loadCapsulePage(ALICE, null, NOW)).nickname).toBe(
      "Sample Nick",
    );
    expect((await loadCapsulePage(BOB, null, NOW)).nickname).toBe("Fan");
    expect((await loadCapsulePage(BOB, "  ", NOW)).nickname).toBe("Fan");
  });

  it("on opening day itself, counts down to the next year once the midnight has passed", async () => {
    const after = new Date("2027-03-24T15:00:01Z");
    const data = await loadCapsulePage(BOB, null, after);
    expect(data).toMatchObject({
      openLabel: "Mar 25, 2028",
      anniversary: "4th",
    });
    expect(data.daysLeft).toBe(366); // 2028 is a leap year
  });
});
