import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handlePhotosGet, type RunAsGuest } from "@/lib/photos/public-api";
import type { PhotosPage } from "@/lib/photos/public-types";
import { createMigratedDb } from "../db/helpers";
import { asGuest, expectedOrder, photoSpecs, seedPhotos } from "./fixtures";

let pg: PGlite;
const specs = photoSpecs();
const order = expectedOrder(specs);

const run: RunAsGuest = (fn) => asGuest(pg, fn);
const get = (query = "") =>
  handlePhotosGet(new Request(`http://localhost/api/photos${query}`), run);
const json = async (res: Response) => (await res.json()) as PhotosPage;

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedPhotos(pg, specs);
});
afterAll(async () => {
  await pg.close();
});

describe("GET /api/photos", () => {
  it("returns 12 photos and a cursor by default", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.items.map((i) => i.id)).toEqual(order.slice(0, 12));
    expect(typeof body.nextCursor).toBe("string");
  });

  it("caps limit at 24", async () => {
    const body = await json(await get("?limit=1000"));
    expect(body.items).toHaveLength(24);
    expect(body.items.map((i) => i.id)).toEqual(order.slice(0, 24));
  });

  it("honours a smaller limit", async () => {
    expect((await json(await get("?limit=5"))).items).toHaveLength(5);
  });

  it("walks the whole list through nextCursor, every photo once, and stops at null", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let calls = 0;
    do {
      const q: string = cursor
        ? `?limit=10&cursor=${encodeURIComponent(cursor)}`
        : "?limit=10";
      const body = await json(await get(q));
      seen.push(...body.items.map((i) => i.id));
      cursor = body.nextCursor;
      calls++;
    } while (cursor && calls < 20);
    expect(seen).toEqual(order);
    expect(calls).toBe(Math.ceil(order.length / 10));
  });

  it("filters by era and member, and keeps the filters across pages", async () => {
    const q = "?album=x-era&member=ay&limit=2";
    const first = await json(await get(q));
    expect(first.items.length).toBeGreaterThan(0);
    expect(
      first.items.every(
        (i) => i.albumSlug === "x-era" && i.memberSlugs.includes("ay"),
      ),
    ).toBe(true);
    expect(first.nextCursor).not.toBeNull();
    const second = await json(
      await get(`${q}&cursor=${encodeURIComponent(first.nextCursor!)}`),
    );
    expect(second.items[0].id).not.toBe(first.items[0].id);
    expect(second.items.every((i) => i.albumSlug === "x-era")).toBe(true);
  });

  it("never returns a draft or an unlicensed photo", async () => {
    const hidden = specs.filter((s) => !order.includes(s.id)).map((s) => s.id);
    const all: string[] = [];
    let cursor: string | null = null;
    do {
      const body: PhotosPage = await json(
        await get(`?limit=24${cursor ? `&cursor=${cursor}` : ""}`),
      );
      all.push(...body.items.map((i) => i.id));
      cursor = body.nextCursor;
    } while (cursor);
    for (const id of hidden) expect(all).not.toContain(id);
  });

  it("rejects bad numbers and bad slugs with 400", async () => {
    for (const q of [
      "?limit=0",
      "?limit=-3",
      "?limit=abc",
      "?limit=1.5",
      "?album=Bad%20Slug!",
      "?member=../etc",
    ])
      expect((await get(q)).status, q).toBe(400);
  });

  it("rejects a tampered, garbage or foreign cursor with 400", async () => {
    const { nextCursor } = await json(await get("?limit=3"));
    const tampered = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(nextCursor!, "base64url").toString()),
        i: "not-an-id",
      }),
    ).toString("base64url");
    for (const cursor of ["garbage", nextCursor!.slice(0, 10), tampered]) {
      const res = await get(`?cursor=${cursor}`);
      expect(res.status, cursor).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid cursor" });
    }
    // A cursor from the unfiltered list does not continue a filtered one.
    expect((await get(`?member=ay&cursor=${nextCursor}`)).status).toBe(400);
  });

  it("treats empty parameters as not set, and an unknown slug as an empty list", async () => {
    const blank = await json(await get("?album=&member=&cursor=&limit="));
    expect(blank.items).toHaveLength(12);
    const none = await json(await get("?member=nobody"));
    expect(none).toEqual({ items: [], nextCursor: null });
  });

  it("is a public response with a short shared cache", async () => {
    const res = await get();
    expect(res.headers.get("cache-control")).toContain("s-maxage=30");
    expect(res.headers.get("content-type")).toContain("application/json");
  });
});
