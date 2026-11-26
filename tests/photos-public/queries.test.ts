import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  InvalidCursorError,
  loadPhotoFilters,
  loadPhotoLayout,
  loadPhotosPage,
} from "@/lib/photos/public-queries";
import type { PhotoItem } from "@/lib/photos/public-types";
import { createMigratedDb } from "../db/helpers";
import {
  ALBUM_X,
  ALBUM_Y,
  asGuest,
  expectedOrder,
  MEMBER_A,
  MEMBER_B,
  photoSpecs,
  seedPhotos,
} from "./fixtures";

let pg: PGlite;
const specs = photoSpecs();
type Opts = {
  album: string | null;
  member: string | null;
  cursor: string | null;
  limit: number;
};
const ALL: Opts = { album: null, member: null, cursor: null, limit: 300 };

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedPhotos(pg, specs);
});
afterAll(async () => {
  await pg.close();
});

const ids = (items: PhotoItem[]) => items.map((i) => i.id);
const page = (opts: Partial<Opts>) =>
  asGuest(pg, (db) => loadPhotosPage(db, { ...ALL, ...opts }));

/** Walks every page with `size` photos each, the way the endless layout does. */
async function walk(size: number, opts: Partial<Opts> = {}) {
  const pages: PhotoItem[][] = [];
  let cursor: string | null = null;
  do {
    const next = await page({ ...opts, cursor, limit: size });
    pages.push(next.items);
    cursor = next.nextCursor;
  } while (cursor);
  return pages;
}

describe("public photo list", () => {
  it("returns only published photos whose media is licensed, and hides drafts", async () => {
    const { items } = await page({});
    const visible = new Set(expectedOrder(specs));
    expect(new Set(ids(items))).toEqual(visible);
    const hidden = specs.filter((s) => !visible.has(s.id));
    expect(hidden.some((s) => s.status === "draft")).toBe(true);
    expect(hidden.some((s) => !s.licensed)).toBe(true);
    for (const s of hidden) expect(ids(items)).not.toContain(s.id);
  });

  it("follows the index order: sort_order, newest taken_on with undated last, newest created_at, id", async () => {
    const { items } = await page({});
    expect(ids(items)).toEqual(expectedOrder(specs));
  });

  it("pages with a keyset cursor and returns every photo exactly once", async () => {
    for (const size of [1, 4, 7, 24]) {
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
    const short = await page({ limit: total - 1 });
    expect(short.nextCursor).not.toBeNull();
  });

  it("keeps the cursor valid when a photo is added at the front between pages", async () => {
    const first = await page({ limit: 5 });
    await pg.exec(`
      insert into media (id, path, url, mime_type, credit, license)
        values ('40000000-0000-4000-8000-0000000000aa', 'media/new.webp', 'https://example.com/new.webp', 'image/webp', 'New', 'licensed');
      insert into photos (id, media_id, sort_order, status)
        values ('30000000-0000-4000-8000-0000000000aa', '40000000-0000-4000-8000-0000000000aa', -1, 'published');
    `);
    try {
      const second = await page({ cursor: first.nextCursor, limit: 300 });
      expect(ids(first.items).concat(ids(second.items))).toEqual(
        expectedOrder(specs),
      );
    } finally {
      await pg.exec(
        "delete from photos where id = '30000000-0000-4000-8000-0000000000aa'",
      );
    }
  });

  it("filters by member slug, in list order", async () => {
    const { items } = await page({ member: "ay" });
    const expected = expectedOrder(specs).filter((id) =>
      specs.find((s) => s.id === id)!.memberIds.includes(MEMBER_A),
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(ids(items)).toEqual(expected);
  });

  it("filters by era slug", async () => {
    const { items } = await page({ album: "x-era" });
    const expected = expectedOrder(specs).filter(
      (id) => specs.find((s) => s.id === id)!.albumId === ALBUM_X,
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(ids(items)).toEqual(expected);
    expect(items.every((i) => i.albumSlug === "x-era")).toBe(true);
  });

  it("combines the member and era filters", async () => {
    const { items } = await page({ album: "y-era", member: "bee" });
    const expected = expectedOrder(specs).filter((id) => {
      const s = specs.find((x) => x.id === id)!;
      return s.albumId === ALBUM_Y && s.memberIds.includes(MEMBER_B);
    });
    expect(expected.length).toBeGreaterThan(0);
    expect(ids(items)).toEqual(expected);
  });

  it("pages through a filtered list without gaps or repeats", async () => {
    const pages = await walk(3, { member: "ay" });
    const all = await page({ member: "ay" });
    expect(ids(pages.flat())).toEqual(ids(all.items));
  });

  it("returns nothing for an unknown or draft member or era", async () => {
    for (const filter of [
      { member: "nobody" },
      { member: "dee" },
      { album: "nowhere" },
      { album: "z-draft" },
    ]) {
      const { items, nextCursor } = await page(filter);
      expect(items).toEqual([]);
      expect(nextCursor).toBeNull();
    }
  });

  it("treats a photo in a draft era as having no era", async () => {
    const { items } = await page({});
    const inDraftEra = specs.filter(
      (s) => s.albumId !== ALBUM_X && s.albumId !== ALBUM_Y,
    );
    const got = items.filter((i) => inDraftEra.some((s) => s.id === i.id));
    expect(got.length).toBeGreaterThan(0);
    expect(got.every((i) => i.albumSlug === null)).toBe(true);
  });

  it("lists only published members, in member order, and never a draft member", async () => {
    const { items } = await page({});
    const both = items.find(
      (i) => specs.find((s) => s.id === i.id)!.memberIds.length === 3,
    )!;
    expect(both.memberSlugs).toEqual(["ay", "bee"]);
    expect(items.flatMap((i) => i.memberSlugs)).not.toContain("dee");
  });

  it("passes the image, credit, source link and details through", async () => {
    const { items } = await page({});
    const one = items.find((i) => i.id === specs[0].id)!;
    expect(one).toMatchObject({
      url: "https://example.public.blob.vercel-storage.com/p1.webp",
      alt: "A friendly alt",
      credit: "Credit 1",
      sourceUrl: null,
      width: 1200,
      height: 800,
      kind: null,
    });
    const two = items.find((i) => i.id === specs[1].id)!;
    expect(two).toMatchObject({
      caption: "A caption",
      kind: "stage",
      sourceUrl: "https://example.com/source/2",
    });
  });

  it("returns a result that survives the JSON cache unchanged", async () => {
    const result = await page({ limit: 9 });
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it("rejects a cursor that is garbage, edited, or from other filters", async () => {
    const { nextCursor } = await page({ limit: 3 });
    const edit = (patch: Record<string, unknown>) =>
      Buffer.from(
        JSON.stringify({
          ...JSON.parse(Buffer.from(nextCursor!, "base64url").toString()),
          ...patch,
        }),
      ).toString("base64url");
    const bad = [
      "garbage",
      "!!!",
      nextCursor!.slice(0, -4),
      edit({ i: "1; drop table photos" }),
      edit({ s: "1" }),
      edit({ t: "2025-02-31" }),
      edit({ extra: 1 }),
      edit({ v: 2 }),
    ];
    for (const cursor of bad)
      await expect(page({ cursor })).rejects.toBeInstanceOf(InvalidCursorError);
    // Issued for "no filter", used with a member filter.
    await expect(
      page({ cursor: nextCursor, member: "ay" }),
    ).rejects.toBeInstanceOf(InvalidCursorError);
  });

  it("caps an oversized limit and floors a tiny one", async () => {
    const big = await page({ limit: 100000 });
    expect(big.items.length).toBeLessThanOrEqual(300);
    const tiny = await page({ limit: 0 });
    expect(tiny.items).toHaveLength(1);
  });

  it("returns an empty page when nothing is published", async () => {
    const empty = await createMigratedDb();
    try {
      const result = await asGuest(empty, (db) => loadPhotosPage(db, ALL));
      expect(result).toEqual({ items: [], nextCursor: null });
    } finally {
      await empty.close();
    }
  });
});

describe("photo filters", () => {
  it("lists published members and eras that have visible photos, with counts", async () => {
    const filters = await asGuest(pg, (db) => loadPhotoFilters(db));
    const visible = new Set(expectedOrder(specs));
    const seen = specs.filter((s) => visible.has(s.id));
    expect(filters.total).toBe(seen.length);
    expect(filters.members.map((m) => [m.slug, m.count])).toEqual([
      ["ay", seen.filter((s) => s.memberIds.includes(MEMBER_A)).length],
      ["bee", seen.filter((s) => s.memberIds.includes(MEMBER_B)).length],
    ]);
    // Newest release first; the draft era and the era with no photos are left out.
    expect(filters.albums.map((a) => [a.slug, a.count])).toEqual([
      ["y-era", seen.filter((s) => s.albumId === ALBUM_Y).length],
      ["x-era", seen.filter((s) => s.albumId === ALBUM_X).length],
    ]);
  });

  it("returns era colors that are valid or null, and a JSON-safe result", async () => {
    const filters = await asGuest(pg, (db) => loadPhotoFilters(db));
    const y = filters.albums.find((a) => a.slug === "y-era")!;
    expect(y.themeFrom).toBe("#4D7CFF");
    expect(y.themeTo).toBeNull();
    expect(y.albumType).toBe("single_album");
    expect(JSON.parse(JSON.stringify(filters))).toEqual(filters);
  });

  it("is empty when nothing is published", async () => {
    const empty = await createMigratedDb();
    try {
      const filters = await asGuest(empty, (db) => loadPhotoFilters(db));
      expect(filters).toEqual({ members: [], albums: [], total: 0 });
    } finally {
      await empty.close();
    }
  });
});

describe("default layout setting", () => {
  it("reads photo_layout and falls back to mosaic for a missing or unusable value", async () => {
    const db = await createMigratedDb();
    try {
      const read = () => asGuest(db, (g) => loadPhotoLayout(g));
      expect(await read()).toBe("mosaic");
      await db.exec(
        `insert into site_settings (key, value) values ('photo_layout', '"collage"')`,
      );
      expect(await read()).toBe("collage");
      await db.exec(
        `update site_settings set value = '"spiral"' where key = 'photo_layout'`,
      );
      expect(await read()).toBe("mosaic");
      await db.exec(
        `update site_settings set value = '42' where key = 'photo_layout'`,
      );
      expect(await read()).toBe("mosaic");
    } finally {
      await db.close();
    }
  });
});
