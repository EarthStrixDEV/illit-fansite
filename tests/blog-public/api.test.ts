import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleBlogGet, type RunAsGuest } from "@/lib/blog/public-api";
import type { BlogPage } from "@/lib/blog/public-types";
import { createMigratedDb } from "../db/helpers";
import { asGuest, expectedOrder, postSpecs, seedBlog } from "./fixtures";

let pg: PGlite;
const specs = postSpecs();
const order = expectedOrder(specs);
const slugOf = (id: string) => specs.find((s) => s.id === id)!.slug;

const run: RunAsGuest = (fn) => asGuest(pg, fn);
const get = (query = "") =>
  handleBlogGet(new Request(`http://localhost/api/blog${query}`), run);
const json = async (res: Response) => (await res.json()) as BlogPage;
const slugs = (page: BlogPage) => page.items.map((i) => i.slug);

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedBlog(pg, specs);
});
afterAll(async () => {
  await pg.close();
});

describe("GET /api/blog", () => {
  it("returns a page of 12 posts and a cursor by default", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage");
    const body = await json(res);
    expect(slugs(body)).toEqual(order.slice(0, 12).map(slugOf));
    expect(typeof body.nextCursor).toBe("string");
  });

  it("caps limit at 24 and honours a smaller one", async () => {
    expect((await json(await get("?limit=1000"))).items).toHaveLength(24);
    expect((await json(await get("?limit=5"))).items).toHaveLength(5);
  });

  it("walks the whole list through nextCursor, every post once, and stops at null", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let calls = 0;
    do {
      const q: string = cursor
        ? `?limit=10&cursor=${encodeURIComponent(cursor)}`
        : "?limit=10";
      const body = await json(await get(q));
      seen.push(...slugs(body));
      cursor = body.nextCursor;
      calls++;
    } while (cursor && calls < 20);
    expect(seen).toEqual(order.map(slugOf));
    expect(calls).toBe(Math.ceil(order.length / 10));
  });

  it("filters by tag and keeps the filter across pages", async () => {
    const expected = expectedOrder(specs, (s) => s.tags.includes("trivia"));
    const first = await json(await get("?tag=trivia&limit=2"));
    expect(slugs(first)).toEqual(expected.slice(0, 2).map(slugOf));
    const second = await json(
      await get(
        `?tag=trivia&limit=2&cursor=${encodeURIComponent(first.nextCursor!)}`,
      ),
    );
    expect(slugs(second)).toEqual(expected.slice(2, 4).map(slugOf));
  });

  it("searches with q, trimming it, and treats an empty q as no search", async () => {
    expect(slugs(await json(await get("?q=%20%20needle%20phrase%20")))).toEqual(
      ["post-33", "post-32"],
    );
    expect(slugs(await json(await get("?q=")))).toEqual(
      order.slice(0, 12).map(slugOf),
    );
    expect(slugs(await json(await get("?q=%25")))).toEqual(["post-31"]);
  });

  it("continues a search with the cursor it returned", async () => {
    const first = await json(await get("?q=title&limit=5"));
    expect(first.nextCursor).not.toBeNull();
    const second = await json(
      await get(
        `?q=title&limit=5&cursor=${encodeURIComponent(first.nextCursor!)}`,
      ),
    );
    expect(second.items.length).toBeGreaterThan(0);
    expect(slugs(second).filter((s) => slugs(first).includes(s))).toEqual([]);
  });

  it("leaves out the excluded post", async () => {
    const top = slugOf(order[0]);
    const body = await json(await get(`?exclude=${top}`));
    expect(slugs(body)).toEqual(order.slice(1, 13).map(slugOf));
  });

  it("gives an empty page for an unknown tag", async () => {
    expect(await json(await get("?tag=nope"))).toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it("answers 400 to a bad query or cursor, and never a 500", async () => {
    const cursor = (await json(await get("?limit=2"))).nextCursor!;
    for (const query of [
      "?limit=abc",
      "?limit=0",
      "?limit=-3",
      "?tag=Bad%20Tag",
      "?tag=a%27b",
      "?exclude=UPPER",
      `?q=${"x".repeat(400)}`,
      "?cursor=garbage",
      `?cursor=${encodeURIComponent(cursor)}&tag=fun`,
    ]) {
      const res = await get(query);
      expect(res.status, query).toBe(400);
      expect(await res.json()).toHaveProperty("error");
    }
  });

  it("cuts a long search to 80 characters instead of failing", async () => {
    const res = await get(`?q=${"x".repeat(200)}`);
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ items: [], nextCursor: null });
  });
});
