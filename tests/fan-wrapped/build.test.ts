import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { as } from "../db/helpers";
import {
  A,
  ALL,
  B,
  C,
  createFixtureDb,
  act,
  ID,
  ownerDb,
  X,
  YEAR,
} from "./helpers";

const world = vi.hoisted(() => ({ pg: null as unknown }));

vi.mock("@/lib/db/client", async () => {
  const h = await import("./helpers");
  return {
    withUser: (id: string | null, fn: (db: never) => Promise<unknown>) =>
      h.withUserOn(world.pg as PGlite, id, fn as never),
    adminDb: () => h.ownerDb(world.pg as PGlite),
  };
});

import { buildSlides, type WrappedSlide } from "@/lib/fan/wrapped";
import {
  buildWrapped,
  upsertSnapshots,
  wrappedKey,
  type SlideRenderer,
  type WrappedStore,
} from "@/lib/fan/wrapped-build";
import { getWrappedSnapshot } from "@/lib/fan/wrapped-read";

let pg: PGlite;
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const puts: string[] = [];
const store: WrappedStore = {
  put: async (key) => {
    puts.push(key);
    return `https://example.test/${key}`;
  },
};
const render: SlideRenderer = async () => png;
const run = (extra: Parameters<typeof buildWrapped>[2] = {}) =>
  buildWrapped(ownerDb(pg), YEAR, { only: ALL, store, render, ...extra });
const snapshotCount = async () =>
  (
    await pg.query<{ n: number }>(
      "select count(*)::int as n from wrapped_snapshots where year = $1",
      [YEAR],
    )
  ).rows[0].n;

beforeAll(async () => {
  pg = await createFixtureDb();
  world.pg = pg;
});
afterAll(async () => {
  await pg.close();
});

describe("aggregation", () => {
  it("counts the Thai calendar year per fan: actions, active days, rank, binder and bias", async () => {
    const r = await run({ store: null });
    expect(r).toMatchObject({
      year: YEAR,
      upserted: 3,
      rendered: 0,
      remaining: 3,
      imagesSkipped: true,
    });

    const a = (await getWrappedSnapshot(A, YEAR))!;
    expect(a).toMatchObject({
      v: 1,
      year: YEAR,
      fandomName: "GLLIT",
      nickname: "Fan A Nick",
      score: 5,
      rank: 1,
      fans: 3,
      activeDays: 4,
      logins: 3,
      liveAttended: 1,
      cardsAdded: 1,
      // the draft card the fan "has" is not on the site, so it is not counted
      binder: { have: 1, want: 1, total: 2 },
      bias: { id: ID.member, name: "Test Member", color: "#FF0066", have: 1 },
      fandom: { fans: 3, actions: 8 },
    });

    const b = (await getWrappedSnapshot(B, YEAR))!;
    expect(b).toMatchObject({
      score: 2,
      rank: 2,
      bias: null,
      binder: { have: 0, want: 0, total: 2 },
    });
    // no fan profile: the account display name
    expect(b.nickname).toBe("Account B");
    expect(await getWrappedSnapshot(C, YEAR)).toMatchObject({
      score: 1,
      rank: 3,
    });
  });

  it("leaves a banned fan out of the snapshots and out of the ranks", async () => {
    const { rows } = await pg.query(
      "select 1 from wrapped_snapshots where user_id = $1",
      [X],
    );
    expect(rows).toHaveLength(0);
    // X has 5 login days, more than anyone, and still every real fan's rank is unaffected
    expect((await getWrappedSnapshot(A, YEAR))!.rank).toBe(1);
  });

  it("gives equal scores the same rank", async () => {
    await act(pg, C, "login", "2027-08-01T10:00:00Z"); // C now has 2, like B
    await run({ store: null });
    expect(await getWrappedSnapshot(B, YEAR)).toMatchObject({
      score: 2,
      rank: 2,
    });
    expect(await getWrappedSnapshot(C, YEAR)).toMatchObject({
      score: 2,
      rank: 2,
    });
    await pg.exec(
      "delete from fan_activity where user_id = 'wr-fan-c' and created_at > '2027-07-01'",
    );
    await run({ store: null });
    expect(await getWrappedSnapshot(C, YEAR)).toMatchObject({
      score: 1,
      rank: 3,
    });
  });

  it("builds only the slides there is data for: no stream, mission or top-track card, no rank among few fans", async () => {
    const a = (await getWrappedSnapshot(A, YEAR))!;
    // 3 fans < MIN_FANS_FOR_RANK: no rank slide yet
    expect(buildSlides(a).map((s) => s.id)).toEqual([
      "intro",
      "days",
      "binder",
      "bias",
    ]);
    const b = (await getWrappedSnapshot(B, YEAR))!;
    expect(buildSlides(b).map((s) => s.id)).toEqual(["intro", "days"]);
  });

  it("uses the fandom name from the site setting", async () => {
    await pg.exec(
      `insert into site_settings (key, value) values ('fandom', '{"name":"TEST FANS","color":"#FF8CC0","debut_date":"2024-03-25"}')`,
    );
    await run({ store: null });
    expect((await getWrappedSnapshot(A, YEAR))!.fandomName).toBe("TEST FANS");
    await pg.exec("delete from site_settings where key = 'fandom'");
    await run({ store: null });
    expect((await getWrappedSnapshot(A, YEAR))!.fandomName).toBe("GLLIT");
  });

  it("writes nothing for an empty filter", async () => {
    expect(await upsertSnapshots(ownerDb(pg), YEAR, "GLLIT", [])).toBe(0);
  });
});

describe("rendering and idempotence", () => {
  it("stores one PNG per slide under wrapped/<year>/<user>/<n>.png and keeps the URLs in the data", async () => {
    puts.length = 0;
    const r = await run();
    expect(r).toMatchObject({
      upserted: 3,
      rendered: 3,
      failed: 0,
      remaining: 0,
      imagesSkipped: false,
    });
    const a = (await getWrappedSnapshot(A, YEAR))!;
    const slides = buildSlides(a);
    expect(a.images).toEqual(
      slides.map((_, i) => `https://example.test/${wrappedKey(YEAR, A, i)}`),
    );
    expect(puts).toEqual(
      expect.arrayContaining(slides.map((_, i) => wrappedKey(YEAR, A, i))),
    );
    expect(wrappedKey(YEAR, A, 0)).toBe(`wrapped/${YEAR}/${A}/0.png`);
  });

  it("passes the nickname and fandom name to the renderer", async () => {
    const seen: [WrappedSlide["id"], string, string][] = [];
    await pg.exec(
      "update wrapped_snapshots set data = data || '{\"images\": []}'",
    );
    await run({
      render: async (slide, _i, _n, nick, fandom) => {
        seen.push([slide.id, nick, fandom]);
        return png;
      },
    });
    expect(seen).toContainEqual(["intro", "Fan A Nick", "GLLIT"]);
  });

  it("is safe to rerun: no duplicates, finished images are kept, only changed fans are rendered again", async () => {
    const before = puts.length;
    const again = await run();
    expect(again).toMatchObject({ upserted: 3, rendered: 0, remaining: 0 });
    expect(puts.length).toBe(before);
    expect(await snapshotCount()).toBe(3);
    expect((await getWrappedSnapshot(A, YEAR))!.images.length).toBeGreaterThan(
      0,
    );

    await act(pg, B, "login", "2027-07-01T10:00:00Z"); // B's numbers change
    const third = await run();
    expect(third).toMatchObject({ upserted: 3, rendered: 1, remaining: 0 });
    expect(puts.slice(before).every((k) => k.includes(`/${B}/`))).toBe(true);
    expect(await snapshotCount()).toBe(3);
    expect(await getWrappedSnapshot(B, YEAR)).toMatchObject({
      score: 3,
      logins: 3,
    });
  });

  it("stops at the time budget and the next run finishes the rest", async () => {
    await pg.exec(
      "update wrapped_snapshots set data = data || '{\"images\": []}'",
    );
    let t = 0;
    const part = await run({ budgetMs: 2500, now: () => (t += 1000) }); // every check advances 1 s
    expect(part.rendered).toBeGreaterThan(0);
    expect(part.rendered).toBeLessThan(3);
    expect(part.remaining).toBe(3 - part.rendered);
    const rest = await run();
    expect(rest).toMatchObject({ rendered: 3 - part.rendered, remaining: 0 });
  });

  it("counts a failed render and leaves that fan for the next run", async () => {
    await pg.exec(
      "update wrapped_snapshots set data = data || '{\"images\": []}'",
    );
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await run({
      render: async (_s, _i, _n, nick) => {
        if (nick === "Account B") throw new Error("boom");
        return png;
      },
    });
    err.mockRestore();
    expect(r).toMatchObject({ rendered: 2, failed: 1, remaining: 1 });
    expect(await run()).toMatchObject({ rendered: 1, failed: 0, remaining: 0 });
  });

  it("rejects a year that is not a year", async () => {
    await expect(buildWrapped(ownerDb(pg), 1999)).rejects.toThrow("bad year");
  });
});

describe("reading a snapshot (RLS)", () => {
  it("a fan reads only their own; another fan and a missing year get null", async () => {
    expect(await getWrappedSnapshot(A, YEAR)).not.toBeNull();
    const rows = await as(pg, B, (tx) =>
      tx.query("select 1 from wrapped_snapshots where user_id = $1", [A]),
    );
    expect(rows.rows).toEqual([]);
    expect(await getWrappedSnapshot(A, YEAR - 1)).toBeNull();
    expect(await getWrappedSnapshot(X, YEAR)).toBeNull(); // banned: no snapshot was built
  });

  it("a fan cannot write snapshots", async () => {
    await expect(
      as(pg, A, (tx) =>
        tx.query(
          "update wrapped_snapshots set data = '{}' where user_id = $1",
          [A],
        ),
      ),
    ).rejects.toThrow(/permission denied|row-level security/);
  });

  it("a row that does not parse gives null, never a crash", async () => {
    await pg.query(
      "update wrapped_snapshots set data = '{}' where user_id = $1 and year = $2",
      [C, YEAR],
    );
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getWrappedSnapshot(C, YEAR)).toBeNull();
    err.mockRestore();
  });
});
