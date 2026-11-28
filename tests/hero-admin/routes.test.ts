import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { HeroDb } from "@/lib/hero/admin-queries";
import type { AdminSlide } from "@/lib/hero/admin-view";
import { MAX_SLIDES } from "@/lib/hero/admin-view";
import { createMigratedDb } from "../db/helpers";
import {
  EDITOR,
  FAN,
  IMG_MISSING,
  IMG_NO_ALT,
  IMG_OK,
  IMG_OK2,
  IMG_TODO,
  NOT_IMAGE,
  insertSlide,
  seedBasics,
} from "./helpers";

// --- mocks: sign-in, the cache and the Neon connection are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "admin" | "editor" | "fan";
    isBanned: boolean;
  },
  pg: null as unknown,
  /** "commit" when a withUser transaction has finished, "revalidate" when the cache is told. */
  log: [] as string[],
}));

vi.mock("@/lib/auth", async () => {
  const { hasRole } = await import("@/lib/roles");
  // Same contract as lib/auth.ts checkRole.
  return {
    checkRole: async (min: "admin" | "editor") => {
      const u = world.user;
      if (!u)
        return {
          ok: false,
          response: Response.json({ error: "Unauthorized" }, { status: 401 }),
        };
      if (!hasRole(u, min))
        return {
          ok: false,
          response: Response.json({ error: "Forbidden" }, { status: 403 }),
        };
      return { ok: true, user: u };
    },
  };
});

vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: async (
      id: string | null,
      fn: (db: HeroDb) => Promise<unknown>,
    ) => {
      const result = await withUserOn(world.pg as PGlite, id, fn);
      world.log.push("commit");
      return result;
    },
  };
});

vi.mock("@/lib/cache", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/cache")>()),
  revalidate: vi.fn(),
}));
import { revalidate, TAG } from "@/lib/cache";

// --- routes under test ---

import { GET as list, POST as create } from "@/app/api/admin/hero-slides/route";
import {
  DELETE as remove,
  GET as detail,
  PATCH as patch,
} from "@/app/api/admin/hero-slides/[id]/route";
import { POST as reorder } from "@/app/api/admin/hero-slides/reorder/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate hero_slides");
  world.user = { id: EDITOR, role: "editor", isBanned: false };
  world.log = [];
  vi.mocked(revalidate)
    .mockReset()
    .mockImplementation(() => {
      world.log.push("revalidate");
    });
});

// --- helpers ---

const MISSING = "00000000-0000-4000-8000-000000000000";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) =>
  new Request("http://test.local/api/admin/hero-slides", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const created = async (body: Record<string, unknown>) =>
  (await (await create(json("POST", body))).json()) as AdminSlide;
const rowCount = async () =>
  (await pg.query<{ n: number }>("select count(*)::int n from hero_slides"))
    .rows[0].n;

describe("who may use the API", () => {
  it("refuses a fan with 403 and a guest with 401 on every route, and changes nothing", async () => {
    const id = await insertSlide(pg);
    for (const user of [
      { id: FAN, role: "fan" as const, isBanned: false },
      null,
    ]) {
      world.user = user;
      const status = user ? 403 : 401;
      const responses = await Promise.all([
        list(),
        create(json("POST", { imageId: IMG_OK })),
        detail(new Request("http://test.local"), ctx(id)),
        patch(json("PATCH", { headline: "Changed" }), ctx(id)),
        remove(new Request("http://test.local"), ctx(id)),
        reorder(json("POST", { ids: [id] })),
      ]);
      expect(responses.map((r) => r.status)).toEqual(Array(6).fill(status));
    }
    expect(await rowCount()).toBe(1);
    const { rows } = await pg.query("select headline from hero_slides");
    expect(rows).toEqual([{ headline: null }]);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("lets an editor in", async () => {
    expect((await list()).status).toBe(200);
  });
});

describe("create", () => {
  it("saves a draft at the end and revalidates the home page after the commit", async () => {
    await insertSlide(pg, { sortOrder: 4 });

    const res = await create(
      json("POST", {
        imageId: IMG_OK,
        headline: "  Sample headline  ",
        subline: "",
        ctaLabel: "Listen",
        ctaUrl: "/music",
        showFrom: "2030-01-01T00:00:00.000Z",
        showUntil: "2030-02-01T00:00:00.000Z",
      }),
    );
    expect(res.status).toBe(201);
    const slide = (await res.json()) as AdminSlide;
    expect(slide).toMatchObject({
      imageId: IMG_OK,
      imageUrl: "https://blob.test/a.webp",
      imageAlt: "Sample alt",
      imageCredit: "Fan Hub",
      imageLicense: "own",
      headline: "Sample headline",
      subline: null,
      ctaLabel: "Listen",
      ctaUrl: "/music",
      showFrom: "2030-01-01T00:00:00.000Z",
      showUntil: "2030-02-01T00:00:00.000Z",
      sortOrder: 5,
      status: "draft",
    });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith([TAG.home]);
    // Revalidating before the commit would let a visitor re-render the old data and cache it.
    expect(world.log).toEqual(["commit", "revalidate"]);
  });

  it("rejects an image with no license (400) and saves nothing", async () => {
    const res = await create(json("POST", { imageId: IMG_TODO }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/no license/i);
    expect(await rowCount()).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("rejects an image that no longer exists, and a file that is not an image", async () => {
    for (const imageId of [IMG_MISSING, NOT_IMAGE]) {
      expect((await create(json("POST", { imageId }))).status).toBe(400);
    }
    expect(await rowCount()).toBe(0);
  });

  it("needs alt text only to publish", async () => {
    expect((await create(json("POST", { imageId: IMG_NO_ALT }))).status).toBe(
      201,
    );
    const res = await create(
      json("POST", { imageId: IMG_NO_ALT, status: "published" }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/alt text/i);
    expect(await rowCount()).toBe(1);
  });

  it("refuses the ninth slide with 409", async () => {
    for (let i = 0; i < MAX_SLIDES; i++)
      expect((await create(json("POST", { imageId: IMG_OK }))).status).toBe(
        201,
      );
    vi.mocked(revalidate).mockClear();
    const res = await create(json("POST", { imageId: IMG_OK }));
    expect(res.status).toBe(409);
    expect(await rowCount()).toBe(MAX_SLIDES);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it.each([
    ["a missing image", {}],
    ["a bad image id", { imageId: "nope" }],
    ["an unknown status", { imageId: IMG_OK, status: "archived" }],
    ["a time that is not ISO", { imageId: IMG_OK, showFrom: "tomorrow" }],
    [
      "a window that ends before it starts",
      {
        imageId: IMG_OK,
        showFrom: "2030-02-01T00:00:00Z",
        showUntil: "2030-01-01T00:00:00Z",
      },
    ],
    [
      "a window that ends when it starts",
      {
        imageId: IMG_OK,
        showFrom: "2030-02-01T00:00:00Z",
        showUntil: "2030-02-01T00:00:00Z",
      },
    ],
    ["button text without a link", { imageId: IMG_OK, ctaLabel: "Go" }],
    ["a link without button text", { imageId: IMG_OK, ctaUrl: "/music" }],
    [
      "a headline over the limit",
      { imageId: IMG_OK, headline: "x".repeat(121) },
    ],
  ])("rejects %s with 400", async (_name, body) => {
    const res = await create(json("POST", body));
    expect(res.status).toBe(400);
    expect(await rowCount()).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("rejects a body that is not JSON", async () => {
    const res = await create(
      new Request("http://test.local", { method: "POST", body: "{" }),
    );
    expect(res.status).toBe(400);
  });
});

describe("button link", () => {
  const post = (ctaUrl: string) =>
    create(json("POST", { imageId: IMG_OK, ctaLabel: "Go", ctaUrl }));

  it.each([
    "/",
    "/music",
    "/music/sample-album?tab=tracks#top",
    "http://example.com",
    "https://example.com/a/b?c=d",
    "HTTPS://EXAMPLE.COM",
  ])("accepts %s", async (url) => {
    expect((await post(url)).status).toBe(201);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)//",
    "data:text/html,<b>x</b>",
    "//evil.example.com",
    "//evil.example.com/path",
    "/\\evil.example.com",
    "/\t/evil.example.com",
    "\\\\evil.example.com",
    "mailto:someone@example.com",
    "music",
    "ftp://example.com",
    "https://",
    "https:evil.example.com",
    "https://exa mple.com",
    "/has space",
    `/${"a".repeat(2000)}`,
  ])("rejects %j", async (url) => {
    const res = await post(url);
    expect(res.status).toBe(400);
    expect(await rowCount()).toBe(0);
  });
});

describe("update", () => {
  it("changes fields, keeps the rest, and revalidates the home page", async () => {
    const slide = await created({
      imageId: IMG_OK,
      headline: "Before",
      ctaLabel: "Go",
      ctaUrl: "/music",
    });
    vi.mocked(revalidate).mockClear();

    const res = await patch(
      json("PATCH", {
        headline: "After",
        imageId: IMG_OK2,
        status: "published",
        showFrom: "2030-01-01T00:00:00Z",
      }),
      ctx(slide.id),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: slide.id,
      headline: "After",
      imageId: IMG_OK2,
      imageUrl: "https://blob.test/b.webp",
      ctaLabel: "Go",
      ctaUrl: "/music",
      showFrom: "2030-01-01T00:00:00.000Z",
      showUntil: null,
      status: "published",
    });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith([TAG.home]);
  });

  it("clears optional fields with null or blank text", async () => {
    const slide = await created({
      imageId: IMG_OK,
      headline: "Sample",
      ctaLabel: "Go",
      ctaUrl: "/music",
      showFrom: "2030-01-01T00:00:00Z",
    });
    const res = await patch(
      json("PATCH", {
        headline: "  ",
        ctaLabel: null,
        ctaUrl: "",
        showFrom: null,
      }),
      ctx(slide.id),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      headline: null,
      ctaLabel: null,
      ctaUrl: null,
      showFrom: null,
    });
  });

  it("checks the button and the window against the saved slide, not just the body", async () => {
    const slide = await created({
      imageId: IMG_OK,
      ctaLabel: "Go",
      ctaUrl: "/music",
      showFrom: "2030-02-01T00:00:00Z",
    });
    vi.mocked(revalidate).mockClear();
    for (const body of [
      { ctaUrl: null }, // label stays, link gone
      { ctaLabel: null }, // link stays, label gone
      { showUntil: "2030-01-01T00:00:00Z" }, // ends before the saved start
      { showFrom: "2030-02-01T00:00:00Z", showUntil: "2030-01-01T00:00:00Z" },
      { ctaUrl: "//evil.example.com" },
    ]) {
      const res = await patch(json("PATCH", body), ctx(slide.id));
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(revalidate).not.toHaveBeenCalled();
    const { rows } = await pg.query(
      "select cta_label, cta_url from hero_slides",
    );
    expect(rows).toEqual([{ cta_label: "Go", cta_url: "/music" }]);
  });

  it("refuses an unlicensed, missing or non-image replacement and keeps the old image", async () => {
    const slide = await created({ imageId: IMG_OK });
    for (const imageId of [IMG_TODO, IMG_MISSING, NOT_IMAGE])
      expect(
        (await patch(json("PATCH", { imageId }), ctx(slide.id))).status,
      ).toBe(400);
    const { rows } = await pg.query("select image_id from hero_slides");
    expect(rows).toEqual([{ image_id: IMG_OK }]);
  });

  it("refuses to publish an image without alt text", async () => {
    const slide = await created({ imageId: IMG_NO_ALT });
    const res = await patch(
      json("PATCH", { status: "published" }),
      ctx(slide.id),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/alt text/i);
  });

  it("still unpublishes a slide whose image lost its license", async () => {
    const id = await insertSlide(pg, {
      imageId: IMG_TODO,
      status: "published",
    });
    const res = await patch(json("PATCH", { status: "draft" }), ctx(id));
    expect(res.status).toBe(200);
    expect(((await res.json()) as AdminSlide).status).toBe("draft");
  });

  it("answers 404 for a slide that is not there, 400 for an empty or invalid body", async () => {
    expect(
      (await patch(json("PATCH", { headline: "x" }), ctx(MISSING))).status,
    ).toBe(404);
    expect(
      (await patch(json("PATCH", { headline: "x" }), ctx("not-a-uuid"))).status,
    ).toBe(404);
    const slide = await created({ imageId: IMG_OK });
    expect((await patch(json("PATCH", {}), ctx(slide.id))).status).toBe(400);
    expect(
      (await patch(json("PATCH", { status: "nope" }), ctx(slide.id))).status,
    ).toBe(400);
  });
});

describe("delete", () => {
  it("deletes a draft and a published slide, and revalidates", async () => {
    const draft = await insertSlide(pg);
    const live = await insertSlide(pg, { status: "published", sortOrder: 1 });
    for (const id of [draft, live]) {
      vi.mocked(revalidate).mockClear();
      const res = await remove(new Request("http://test.local"), ctx(id));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ deleted: true });
      expect(revalidate).toHaveBeenCalledExactlyOnceWith([TAG.home]);
    }
    expect(await rowCount()).toBe(0);
  });

  it("answers 404 for a slide that is not there, without revalidating", async () => {
    const res = await remove(new Request("http://test.local"), ctx(MISSING));
    expect(res.status).toBe(404);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("reorder", () => {
  it("saves the new order and revalidates the home page", async () => {
    const a = await insertSlide(pg, { headline: "A", sortOrder: 0 });
    const b = await insertSlide(pg, { headline: "B", sortOrder: 1 });
    const c = await insertSlide(pg, { headline: "C", sortOrder: 2 });

    const res = await reorder(json("POST", { ids: [c, a, b] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith([TAG.home]);

    const items = ((await (await list()).json()) as { items: AdminSlide[] })
      .items;
    expect(items.map((s) => s.headline)).toEqual(["C", "A", "B"]);
    expect(items.map((s) => s.sortOrder)).toEqual([0, 1, 2]);
  });

  it("refuses a stale list with 409 and changes nothing", async () => {
    const a = await insertSlide(pg, { sortOrder: 0 });
    const b = await insertSlide(pg, { sortOrder: 1 });
    const c = await insertSlide(pg, { sortOrder: 2 });
    const status = async (ids: string[]) =>
      (await reorder(json("POST", { ids }))).status;

    expect(await status([c, b])).toBe(409); // one missing
    expect(await status([c, b, a, MISSING])).toBe(409); // one that is not there
    expect(await status([c, b, b])).toBe(400); // a duplicate
    expect(revalidate).not.toHaveBeenCalled();
    const { rows } = await pg.query<{ id: string }>(
      "select id from hero_slides order by sort_order",
    );
    expect(rows.map((r) => r.id)).toEqual([a, b, c]);
  });
});

describe("list", () => {
  it("returns every slide in carousel order, drafts included", async () => {
    await insertSlide(pg, { headline: "Second", sortOrder: 1 });
    await insertSlide(pg, {
      headline: "First",
      sortOrder: 0,
      status: "published",
    });
    const { items } = (await (await list()).json()) as {
      items: AdminSlide[];
    };
    expect(items.map((s) => [s.headline, s.status])).toEqual([
      ["First", "published"],
      ["Second", "draft"],
    ]);
    expect(items[0]).toMatchObject({
      imageUrl: "https://blob.test/a.webp",
      imageLicense: "own",
    });
  });
});
