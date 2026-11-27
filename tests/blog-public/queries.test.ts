import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  escapeLike,
  InvalidCursorError,
  loadBlogCalendar,
  loadBlogPage,
  loadBlogPost,
  loadBlogSlugs,
  loadBlogTags,
} from "@/lib/blog/public-queries";
import type { BlogCard } from "@/lib/blog/public-types";
import { readingMinutes } from "@/lib/blog/text";
import { createMigratedDb } from "../db/helpers";
import {
  asGuest,
  expectedOrder,
  isVisible,
  MEMBER_A,
  postId,
  postSpecs,
  seedBlog,
} from "./fixtures";

let pg: PGlite;
const specs = postSpecs();
const spec = (n: number) => specs.find((s) => s.n === n)!;
const slugOf = (id: string) => specs.find((s) => s.id === id)!.slug;
type Opts = {
  tag: string | null;
  q: string | null;
  exclude?: string | null;
  cursor: string | null;
  limit: number;
};
const ALL: Opts = { tag: null, q: null, cursor: null, limit: 50 };

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedBlog(pg, specs);
});
afterAll(async () => {
  await pg.close();
});

const ids = (items: BlogCard[]) =>
  items.map((i) => specs.find((s) => s.slug === i.slug)!.id);
const page = (opts: Partial<Opts>) =>
  asGuest(pg, (db) => loadBlogPage(db, { ...ALL, ...opts }));

/** Walks every page with `size` posts each, the way "Load more" does. */
async function walk(size: number, opts: Partial<Opts> = {}) {
  const pages: BlogCard[][] = [];
  let cursor: string | null = null;
  do {
    const next = await page({ ...opts, cursor, limit: size });
    pages.push(next.items);
    cursor = next.nextCursor;
  } while (cursor);
  return pages;
}

describe("public blog list", () => {
  it("returns only published posts that are not scheduled, newest first with the id as tie-break", async () => {
    const { items } = await page({});
    expect(ids(items)).toEqual(expectedOrder(specs));
    const hidden = specs.filter((s) => !isVisible(s));
    expect(hidden.some((s) => s.status === "draft")).toBe(true);
    expect(hidden.some((s) => s.publishedAt.startsWith("2999"))).toBe(true);
    for (const s of hidden)
      expect(items.map((i) => i.slug)).not.toContain(s.slug);
  });

  it("pages with a keyset cursor and returns every post exactly once", async () => {
    for (const size of [1, 4, 7, 12]) {
      const pages = await walk(size);
      expect(ids(pages.flat())).toEqual(expectedOrder(specs));
      expect(pages.slice(0, -1).every((p) => p.length === size)).toBe(true);
    }
  });

  it("gives a null nextCursor on the last page, and only there", async () => {
    const total = expectedOrder(specs).length;
    const exact = await page({ limit: total });
    expect(exact.items).toHaveLength(total);
    expect(exact.nextCursor).toBeNull();
    expect((await page({ limit: total - 1 })).nextCursor).not.toBeNull();
  });

  it("keeps the cursor valid when a newer post is published between pages", async () => {
    const first = await page({ limit: 5 });
    await pg.exec(`
      insert into posts (id, slug, title, body_md, status, published_at)
        values ('50000000-0000-4000-8000-0000000000aa', 'fresh', 'Fresh', 'x', 'published', '2026-12-01T00:00:00.000000Z');
    `);
    try {
      const second = await page({ cursor: first.nextCursor, limit: 50 });
      expect(ids(first.items).concat(ids(second.items))).toEqual(
        expectedOrder(specs),
      );
    } finally {
      await pg.exec(
        "delete from posts where id = '50000000-0000-4000-8000-0000000000aa'",
      );
    }
  });

  it("filters by tag slug, in list order, and pages inside the filter", async () => {
    for (const tag of ["era-recap", "trivia", "song-analysis", "fun"]) {
      const expected = expectedOrder(specs, (s) => s.tags.includes(tag));
      expect(expected.length).toBeGreaterThan(1);
      expect(ids((await page({ tag })).items)).toEqual(expected);
      expect(ids((await walk(3, { tag })).flat())).toEqual(expected);
    }
  });

  it("gives an empty page for a tag nobody has or that has no visible posts", async () => {
    expect((await page({ tag: "nope" })).items).toEqual([]);
    expect(await page({ tag: "unused" })).toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it("searches title, excerpt and body without regard to case", async () => {
    const { items } = await page({ q: "needle PHRASE" });
    expect(ids(items)).toEqual([postId(33), postId(32)]);
    expect(ids((await page({ q: "post 12 title" })).items)).toEqual([
      postId(12),
    ]);
  });

  it("matches % and _ in a search as plain characters", async () => {
    expect(ids((await page({ q: "100%" })).items)).toEqual([postId(31)]);
    expect(ids((await page({ q: "fun_time" })).items)).toEqual([postId(31)]);
    expect((await page({ q: "%" })).items.map((i) => i.slug)).toEqual([
      "post-31",
    ]);
    expect((await page({ q: "_" })).items.map((i) => i.slug)).toEqual([
      "post-31",
    ]);
    expect(escapeLike("a%b_c\\d")).toBe("a\\%b\\_c\\\\d");
  });

  it("combines a search with a tag and pages through it", async () => {
    const expected = expectedOrder(
      specs,
      (s) => s.tags.includes("trivia") && /post \d+ title/i.test(s.title),
    );
    const pages = await walk(2, { tag: "trivia", q: "title" });
    expect(ids(pages.flat())).toEqual(expected);
  });

  it("leaves out the excluded post", async () => {
    const newest = expectedOrder(specs)[0];
    const { items } = await page({ exclude: slugOf(newest) });
    expect(ids(items)).toEqual(expectedOrder(specs).slice(1));
  });

  it("rejects a malformed, tampered or foreign cursor", async () => {
    const withTag = await page({ tag: "fun", limit: 2 });
    const cursor = withTag.nextCursor;
    expect(cursor).not.toBeNull();
    for (const bad of [
      "garbage",
      "e30",
      cursor!.slice(0, -4),
      cursor!, // issued for tag=fun, used with no tag
    ]) {
      await expect(page({ cursor: bad })).rejects.toBeInstanceOf(
        InvalidCursorError,
      );
    }
    // The same cursor continues its own list.
    const next = await page({ tag: "fun", cursor });
    expect(next.items.length).toBeGreaterThan(0);
  });

  it("clamps the limit to 1..50", async () => {
    expect((await page({ limit: 0 })).items).toHaveLength(1);
    expect((await page({ limit: 5000 })).items.length).toBeLessThanOrEqual(50);
  });
});

describe("blog cards", () => {
  const card = async (n: number) =>
    (await page({})).items.find((i) => i.slug === spec(n).slug)!;

  it("marks only source = ai as AI", async () => {
    const { items } = await page({});
    for (const item of items) {
      const s = specs.find((x) => x.slug === item.slug)!;
      expect(item.isAi).toBe(s.source === "ai");
    }
    expect(items.some((i) => i.isAi)).toBe(true);
    expect(items.some((i) => !i.isAi)).toBe(true);
  });

  it("shows a cover only when its media is licensed", async () => {
    const licensed = await card(2);
    expect(licensed.cover).toEqual({
      url: "https://example.public.blob.vercel-storage.com/b2.webp",
      alt: "Cover alt",
      width: 1600,
      height: 900,
      credit: "Credit 2",
      sourceUrl: "https://example.com/source/2",
    });
    expect((await card(4)).cover?.alt).toBe("Cover image for Post 4 title");
    // Post 14 has a cover, but its media license is still `todo`: the view hides it and the post lists without it.
    expect(spec(14).hasCover && !spec(14).licensed).toBe(true);
    expect((await card(14)).cover).toBeNull();
    // Posts without a cover are fine too.
    expect((await card(1)).cover).toBeNull();
  });

  it("uses the saved excerpt and reading time, else derives them from the body", async () => {
    const saved = await card(1);
    expect(saved.excerpt).toBe("Excerpt of post 1.");
    expect(saved.readMinutes).toBe(spec(1).readMinutes);
    const derived = await card(5); // excerpt null, read_minutes saved
    expect(derived.excerpt.startsWith("Heading 5 Body of post 5.")).toBe(true);
    expect(derived.readMinutes).toBe(spec(5).readMinutes);
    const noMinutes = await card(4); // read_minutes null
    expect(noMinutes.readMinutes).toBe(readingMinutes(spec(4).body));
  });

  it("lists each post's tags by name", async () => {
    const six = await card(6);
    expect(six.tags.map((t) => t.slug)).toEqual([...spec(6).tags].sort());
    expect(six.tags.every((t) => t.name.length > 0)).toBe(true);
    expect((await card(31)).tags).toEqual([]);
  });
});

describe("tags, calendar and slugs", () => {
  it("counts visible posts per tag and leaves out tags with none", async () => {
    const out = await asGuest(pg, loadBlogTags);
    const expected = ["era-recap", "trivia", "song-analysis", "fun"].map(
      (slug) => ({
        slug,
        count: specs.filter((s) => isVisible(s) && s.tags.includes(slug))
          .length,
      }),
    );
    expect(out.map((t) => t.slug).sort()).toEqual(
      expected.map((t) => t.slug).sort(),
    );
    for (const e of expected)
      expect(out.find((t) => t.slug === e.slug)!.count).toBe(e.count);
    expect(out.map((t) => t.name)).toEqual(
      [...out.map((t) => t.name)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it("lists the days of a month that have a post, with each day's newest post", async () => {
    const cal = await asGuest(pg, (db) => loadBlogCalendar(db, "2026-10"));
    expect(cal.month).toBe("2026-10");
    const visibleDays = new Set(
      specs
        .filter((s) => isVisible(s) && s.publishedAt.startsWith("2026-10"))
        .map((s) => s.publishedAt.slice(0, 10)),
    );
    expect(cal.days.map((d) => d.date)).toEqual([...visibleDays].sort());
    // 2026-10-01 holds posts 1, 2, 3 at two timestamps; the newest (latest key, then id) wins.
    const first = expectedOrder(specs, (s) =>
      s.publishedAt.startsWith("2026-10-01"),
    )[0];
    expect(cal.days[0].slug).toBe(slugOf(first));
    // September's extra posts stay out of October, and a bad month is empty.
    expect(cal.days.every((d) => d.date.startsWith("2026-10"))).toBe(true);
    expect(
      (await asGuest(pg, (db) => loadBlogCalendar(db, "oops"))).days,
    ).toEqual([]);
    expect(
      (await asGuest(pg, (db) => loadBlogCalendar(db, "2026-09"))).days,
    ).toHaveLength(3);
  });

  it("lists slugs newest first and only the visible ones", async () => {
    const slugs = await asGuest(pg, loadBlogSlugs);
    expect(slugs).toEqual(expectedOrder(specs).map(slugOf));
  });
});

describe("one post", () => {
  const post = (slug: string) => asGuest(pg, (db) => loadBlogPost(db, slug));

  it("is null for an unknown, draft or scheduled post", async () => {
    expect(await post("nope")).toBeNull();
    expect(await post(spec(10).slug)).toBeNull(); // draft
    expect(await post(spec(27).slug)).toBeNull(); // scheduled for later
  });

  it("returns the whole body, reading time and AI flag", async () => {
    const p = (await post(spec(3).slug))!;
    expect(p.title).toBe("Post 3 title");
    expect(p.bodyMd).toBe(spec(3).body);
    expect(p.isAi).toBe(true);
    expect(p.readMinutes).toBe(spec(3).readMinutes);
    expect((await post(spec(4).slug))!.readMinutes).toBe(
      readingMinutes(spec(4).body),
    );
  });

  it("links the previous (older) and next (newer) post in list order", async () => {
    const order = expectedOrder(specs);
    for (const index of [0, 5, order.length - 1]) {
      const p = (await post(slugOf(order[index])))!;
      expect(p.next?.slug ?? null).toBe(
        index === 0 ? null : slugOf(order[index - 1]),
      );
      expect(p.prev?.slug ?? null).toBe(
        index === order.length - 1 ? null : slugOf(order[index + 1]),
      );
    }
  });

  it("names the published member it is about, and hides a draft member", async () => {
    expect(spec(8).memberId).toBe(MEMBER_A);
    expect((await post(spec(8).slug))!.member).toEqual({
      slug: "ay",
      stageName: "Ay",
    });
    expect((await post(spec(16).slug))!.member).toBeNull();
    expect((await post(spec(1).slug))!.member).toBeNull();
  });

  it("lists up to three related posts, never itself, sharing tags first", async () => {
    const p = (await post(spec(6).slug))!;
    expect(p.related).toHaveLength(3);
    expect(p.related.map((r) => r.slug)).not.toContain(p.slug);
    const mine = new Set(p.tags.map((t) => t.slug));
    const shares = (c: BlogCard) =>
      c.tags.filter((t) => mine.has(t.slug)).length;
    const counts = p.related.map(shares);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(counts[0]).toBeGreaterThan(0);
    // Drafts and scheduled posts never show up as related.
    for (const r of p.related)
      expect(isVisible(specs.find((s) => s.slug === r.slug)!)).toBe(true);
  });
});
