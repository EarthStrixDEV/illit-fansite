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
import type { AdminPage } from "@/lib/pages/admin-view";
import { createMigratedDb } from "../db/helpers";
import { EDITOR, FAN, seedUsers } from "./helpers";

// --- mocks: sign-in, the cache and the Neon connection are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "admin" | "editor" | "fan";
    isBanned: boolean;
  },
  pg: null as unknown,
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
    withUser: (id: string | null, fn: (db: never) => Promise<unknown>) =>
      withUserOn(world.pg as PGlite, id, fn),
  };
});

vi.mock("@/lib/cache", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/cache")>()),
  revalidate: vi.fn(),
}));
import { revalidate, TAG } from "@/lib/cache";

// --- routes under test ---

import { GET as list, POST as create } from "@/app/api/admin/pages/route";
import {
  DELETE as remove,
  GET as detail,
  PATCH as patch,
} from "@/app/api/admin/pages/[id]/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedUsers(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate pages");
  world.user = { id: EDITOR, role: "editor", isBanned: false };
  vi.mocked(revalidate).mockReset();
});

// --- helpers ---

const MISSING = "00000000-0000-4000-8000-000000000000";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) =>
  new Request("http://test/api/admin/pages", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const base = { slug: "about", title: "About" };

async function add(over: Record<string, unknown> = {}) {
  const res = await create(json("POST", { ...base, ...over }));
  expect(res.status).toBe(201);
  return (await res.json()) as AdminPage;
}

const count = async () =>
  (await pg.query<{ n: number }>("select count(*)::int n from pages")).rows[0]
    .n;

describe("who may call", () => {
  const someId = ctx(MISSING);
  const calls: [string, () => Promise<Response>][] = [
    ["GET list", () => list()],
    ["POST create", () => create(json("POST", base))],
    ["GET one", () => detail(new Request("http://test"), someId)],
    ["PATCH", () => patch(json("PATCH", { title: "x" }), someId)],
    ["DELETE", () => remove(new Request("http://test"), someId)],
  ];

  it.each(calls)(
    "%s answers 401 to a guest and writes nothing",
    async (_n, call) => {
      world.user = null;
      expect((await call()).status).toBe(401);
      expect(await count()).toBe(0);
      expect(revalidate).not.toHaveBeenCalled();
    },
  );

  it.each(calls)("%s answers 403 to a fan", async (_n, call) => {
    world.user = { id: FAN, role: "fan", isBanned: false };
    expect((await call()).status).toBe(403);
    expect(await count()).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/pages", () => {
  it("creates a draft with an empty body, answers 201 and revalidates the pages tag", async () => {
    const res = await create(json("POST", base));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      slug: "about",
      title: "About",
      bodyMd: "",
      status: "draft",
    });
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledWith([TAG.pages]);
  });

  it("answers 400 for an invalid body, naming the field, and writes nothing", async () => {
    const bad: [Record<string, unknown>, RegExp][] = [
      [{ slug: "" }, /^slug: /],
      [{ slug: "About Us" }, /^slug: /],
      [{ slug: "-about" }, /^slug: /],
      [{ slug: "about--us" }, /^slug: /],
      [{ slug: "a".repeat(81) }, /^slug: /],
      [{ title: "   " }, /^title: /],
      [{ title: "t".repeat(201) }, /^title: /],
      [{ status: "live" }, /^status: /],
      [{ bodyMd: "x".repeat(50_001) }, /^bodyMd: /],
      [{ bodyMd: "a\u0000b" }, /^bodyMd: /],
      [{ bodyMd: 5 }, /^bodyMd: /],
    ];
    for (const [over, message] of bad) {
      const res = await create(json("POST", { ...base, ...over }));
      expect(res.status, JSON.stringify(over).slice(0, 60)).toBe(400);
      expect((await res.json()).error).toMatch(message);
    }
    const notJson = await create(
      new Request("http://test", { method: "POST", body: "{" }),
    );
    expect(notJson.status).toBe(400);
    expect(await count()).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("accepts a body of exactly 50,000 characters", async () => {
    const page = await add({ bodyMd: "x".repeat(50_000) });
    expect(page.bodyMd).toHaveLength(50_000);
  });

  it("answers 409 for a slug that is already used and keeps the first page", async () => {
    await add({ bodyMd: "first" });
    vi.mocked(revalidate).mockReset();

    const res = await create(json("POST", { ...base, title: "Second" }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/slug is already used/);
    expect(await count()).toBe(1);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("GET", () => {
  it("lists the pages by title with their bodies", async () => {
    await add({ slug: "zed", title: "Zed", bodyMd: "z" });
    await add({ slug: "abc", title: "Abc", bodyMd: "a" });

    const res = await list();
    expect(res.status).toBe(200);
    const { items } = (await res.json()) as { items: AdminPage[] };
    expect(items.map((p) => [p.slug, p.bodyMd])).toEqual([
      ["abc", "a"],
      ["zed", "z"],
    ]);
  });

  it("returns one page, or 404 for an unknown or malformed id", async () => {
    const created = await add();
    const ok = await detail(new Request("http://test"), ctx(created.id));
    expect(ok.status).toBe(200);
    expect((await ok.json()).title).toBe("About");

    for (const id of [MISSING, "not-a-uuid"])
      expect((await detail(new Request("http://test"), ctx(id))).status).toBe(
        404,
      );
  });
});

describe("PATCH /api/admin/pages/[id]", () => {
  it("changes fields, keeps the rest and revalidates the pages tag", async () => {
    const created = await add({ bodyMd: "keep me" });
    vi.mocked(revalidate).mockReset();

    const res = await patch(
      json("PATCH", { title: "About us", status: "published" }),
      ctx(created.id),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      slug: "about",
      title: "About us",
      bodyMd: "keep me",
      status: "published",
    });
    expect(revalidate).toHaveBeenCalledWith([TAG.pages]);
  });

  it("answers 400 for an empty or invalid body and changes nothing", async () => {
    const created = await add();
    vi.mocked(revalidate).mockReset();
    for (const body of [{}, { slug: "Bad Slug" }, { status: "nope" }]) {
      const res = await patch(json("PATCH", body), ctx(created.id));
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown or malformed id", async () => {
    for (const id of [MISSING, "not-a-uuid"])
      expect((await patch(json("PATCH", { title: "x" }), ctx(id))).status).toBe(
        404,
      );
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 409 when the new slug belongs to another page", async () => {
    await add();
    const other = await add({ slug: "faq", title: "FAQ" });
    vi.mocked(revalidate).mockReset();

    const res = await patch(json("PATCH", { slug: "about" }), ctx(other.id));
    expect(res.status).toBe(409);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/admin/pages/[id]", () => {
  it("deletes a draft and revalidates the pages tag", async () => {
    const created = await add();
    vi.mocked(revalidate).mockReset();

    const res = await remove(new Request("http://test"), ctx(created.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(await count()).toBe(0);
    expect(revalidate).toHaveBeenCalledWith([TAG.pages]);
  });

  it("answers 409 for a published page and keeps it", async () => {
    const created = await add({ status: "published" });
    vi.mocked(revalidate).mockReset();

    const res = await remove(new Request("http://test"), ctx(created.id));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Archive this page/);
    expect(await count()).toBe(1);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown or malformed id", async () => {
    for (const id of [MISSING, "not-a-uuid"])
      expect((await remove(new Request("http://test"), ctx(id))).status).toBe(
        404,
      );
  });
});
