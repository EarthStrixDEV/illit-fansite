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
import { A, B, createFixtureDb, X, YEAR } from "./helpers";

const world = vi.hoisted(() => ({
  pg: null as unknown,
  user: null as null | { id: string; isBanned: boolean },
  rendered: [] as number[],
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => world.user,
  getSessionUserId: async () => world.user?.id ?? null,
}));
vi.mock("@/lib/db/client", async () => {
  const h = await import("./helpers");
  return {
    withUser: (id: string | null, fn: (db: never) => Promise<unknown>) =>
      h.withUserOn(world.pg as PGlite, id, fn as never),
    adminDb: () => h.ownerDb(world.pg as PGlite),
  };
});
// next/og needs the Next runtime: the route tests check what is served, not how the PNG is drawn.
vi.mock("@/lib/fan/wrapped-image", () => ({
  renderSlidePng: async (_s: unknown, i: number) => {
    world.rendered.push(i);
    return new Uint8Array([0x89, 0x50, 0x4e, 0x47, i]);
  },
}));

import { GET as cron } from "@/app/api/cron/build-wrapped/route";
import { GET as image } from "@/app/api/fan/wrapped/[year]/image/[n]/route";

const callCron = (query = "", authorization?: string) =>
  cron(
    new Request(`http://localhost/api/cron/build-wrapped${query}`, {
      headers: authorization ? { authorization } : {},
    }),
  );
const callImage = (year: string, n: string, query = "") =>
  image(
    new Request(`http://localhost/api/fan/wrapped/${year}/image/${n}${query}`),
    { params: Promise.resolve({ year, n }) },
  );
const snapshots = async () =>
  (
    await (world.pg as PGlite).query<{ n: number }>(
      "select count(*)::int as n from wrapped_snapshots",
    )
  ).rows[0].n;

beforeAll(async () => {
  world.pg = await createFixtureDb();
});
afterAll(async () => {
  await (world.pg as PGlite).close();
});
beforeEach(() => {
  // "Now" is Dec 1 2027 in Bangkok: the cron's moment, and the year the fixtures live in.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-12-01T00:00:00Z"));
  vi.unstubAllEnvs();
  vi.stubEnv("CRON_SECRET", "test-secret");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  world.user = null;
  world.rendered = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("GET /api/cron/build-wrapped", () => {
  it("401 without the secret or with a wrong one, and nothing is written", async () => {
    expect((await callCron()).status).toBe(401);
    expect((await callCron("", "Bearer nope")).status).toBe(401);
    expect(await snapshots()).toBe(0);
  });

  it("500 when the server has no CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await callCron("", "Bearer test-secret")).status).toBe(500);
    expect(await snapshots()).toBe(0);
  });

  it("400 for a year that is not a year", async () => {
    for (const q of ["?year=abc", "?year=2025", "?year=3000", "?year=2027.5"]) {
      expect((await callCron(q, "Bearer test-secret")).status, q).toBe(400);
    }
    expect(await snapshots()).toBe(0);
  });

  it("builds the current Thai year by default, and says images were skipped without storage", async () => {
    const res = await callCron("", "Bearer test-secret");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      year: YEAR,
      upserted: 3,
      rendered: 0,
      remaining: 3,
      imagesSkipped: true,
    });
    expect(await snapshots()).toBe(3);
  });

  it("is idempotent: a second call, or ?year=, upserts the same rows", async () => {
    const res = await callCron(`?year=${YEAR}`, "Bearer test-secret");
    expect(await res.json()).toMatchObject({ year: YEAR, upserted: 3 });
    expect(await snapshots()).toBe(3);
  });

  it("another year with no activity writes nothing", async () => {
    const res = await callCron("?year=2026", "Bearer test-secret");
    // the fixture's year-edge login (Jan 1 2027 Bangkok) is not 2026
    expect(await res.json()).toMatchObject({ year: 2026, upserted: 0 });
    expect(await snapshots()).toBe(3);
  });

  it("500 with a plain message when the build throws", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const orig = world.pg;
    world.pg = {
      exec: () => Promise.reject(new Error("down")),
      query: () => Promise.reject(new Error("down")),
    };
    const res = await callCron("", "Bearer test-secret");
    world.pg = orig;
    err.mockRestore();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "build failed" });
  });
});

describe("GET /api/fan/wrapped/[year]/image/[n]", () => {
  it("401 for a guest, a banned account and bad input is 404 before anything loads", async () => {
    expect((await callImage(String(YEAR), "0")).status).toBe(401);
    world.user = { id: X, isBanned: true };
    expect((await callImage(String(YEAR), "0")).status).toBe(401);
    world.user = { id: A, isBanned: false };
    for (const [y, n] of [
      ["2026x", "0"],
      ["2025", "0"],
      ["2099", "0"],
      [String(YEAR), "x"],
      [String(YEAR), "-1"],
      [String(YEAR), "123"],
    ]) {
      expect((await callImage(y, n)).status, `${y}/${n}`).toBe(404);
    }
  });

  it("renders the fan's own slide as a PNG when no stored copy exists, with download headers on request", async () => {
    world.user = { id: A, isBanned: false };
    const res = await callImage(String(YEAR), "1", "?download=1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("content-disposition")).toBe(
      `attachment; filename="wrapped-${YEAR}-2.png"`,
    );
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([
      0x89, 0x50, 0x4e, 0x47, 1,
    ]);
    expect(world.rendered).toEqual([1]);
    const inline = await callImage(String(YEAR), "0");
    expect(inline.headers.get("content-disposition")).toContain("inline");
  });

  it("404 for a slide the fan did not earn and for a fan with no snapshot", async () => {
    world.user = { id: B, isBanned: false }; // B has 2 slides (intro, days)
    expect((await callImage(String(YEAR), "1")).status).toBe(200);
    expect((await callImage(String(YEAR), "2")).status).toBe(404);
    world.user = { id: "wr-nobody", isBanned: false };
    expect((await callImage(String(YEAR), "0")).status).toBe(404);
  });

  it("serves the stored Blob copy when there is one, and only ever fetches Blob hosts", async () => {
    const pg = world.pg as PGlite;
    const fetchMock = vi.fn(
      async () => new Response(new Uint8Array([9, 9, 9])),
    );
    vi.stubGlobal("fetch", fetchMock);
    world.user = { id: A, isBanned: false };

    await pg.query(
      `update wrapped_snapshots set data = data || jsonb_build_object('images', $2::jsonb) where user_id = $1`,
      [
        A,
        JSON.stringify([
          "https://abc123.public.blob.vercel-storage.com/wrapped/x/0.png",
          "https://evil.example/1.png",
        ]),
      ],
    );
    const stored = await callImage(String(YEAR), "0");
    expect([...new Uint8Array(await stored.arrayBuffer())]).toEqual([9, 9, 9]);
    expect(world.rendered).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // a URL that is not a Blob host is never fetched: the slide is rendered instead
    const other = await callImage(String(YEAR), "1");
    expect(other.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(world.rendered).toEqual([1]);

    // a stored copy that cannot be fetched falls back to rendering
    fetchMock.mockResolvedValueOnce(new Response("no", { status: 404 }));
    const fallback = await callImage(String(YEAR), "0");
    expect(fallback.status).toBe(200);
    expect(world.rendered).toEqual([1, 0]);
  });
});
