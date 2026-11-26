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
import type { AdminMember } from "@/lib/members/admin-view";
import { createMigratedDb } from "../db/helpers";
import { AVATAR, seedBasics } from "./helpers";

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
    withUser: (
      id: string | null,
      fn: Parameters<typeof import("./helpers").withUserOn>[2],
    ) => withUserOn(world.pg as PGlite, id, fn),
  };
});

vi.mock("@/lib/cache", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/cache")>()),
  revalidate: vi.fn(),
}));
import { revalidate } from "@/lib/cache";

// --- routes under test ---

import { GET as list, POST as create } from "@/app/api/admin/members/route";
import {
  DELETE as remove,
  GET as detail,
  PATCH as patch,
} from "@/app/api/admin/members/[id]/route";
import { PUT as reorder } from "@/app/api/admin/members/reorder/route";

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
  await pg.exec("truncate members cascade");
  world.user = { id: "u-editor", role: "editor", isBanned: false };
  vi.mocked(revalidate).mockReset();
});

// --- helpers ---

const MISSING = "00000000-0000-4000-8000-000000000000";
const SRC = "https://beliftlab.com/artist/profile/Illit";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) =>
  new Request("http://test/api/admin/members", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const base = { stageName: "Yunah", colorHex: "#FFB3D1" };

async function add(over: Record<string, unknown> = { slug: "yunah" }) {
  const res = await create(json("POST", { ...base, ...over }));
  expect(res.status).toBe(201);
  return (await res.json()) as AdminMember;
}

describe("who may call", () => {
  const someId = ctx(MISSING);
  const calls: [string, () => Promise<Response>][] = [
    ["GET list", () => list()],
    ["POST create", () => create(json("POST", { ...base, slug: "x" }))],
    ["GET one", () => detail(new Request("http://test"), someId)],
    ["PATCH", () => patch(json("PATCH", { bio: "x" }), someId)],
    ["DELETE", () => remove(new Request("http://test"), someId)],
    ["PUT reorder", () => reorder(json("PUT", { ids: [MISSING] }))],
  ];

  it.each(calls)(
    "%s answers 401 to a guest and writes nothing",
    async (_n, call) => {
      world.user = null;
      const res = await call();
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
      expect(revalidate).not.toHaveBeenCalled();
      expect((await pg.query("select 1 from members")).rows).toHaveLength(0);
    },
  );

  it.each(calls)("%s answers 403 to a fan", async (_n, call) => {
    world.user = { id: "u-fan", role: "fan", isBanned: false };
    const res = await call();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("lets an admin in", async () => {
    world.user = { id: "u-editor", role: "admin", isBanned: false };
    expect((await list()).status).toBe(200);
  });
});

describe("POST /api/admin/members", () => {
  it("creates a member with facts and revalidates its tags", async () => {
    const res = await create(
      json("POST", {
        ...base,
        slug: "yunah",
        nameNative: "윤아",
        position: ["Vocal"],
        avatarId: AVATAR,
        facts: [
          { label: "Height", value: "165 cm", sourceUrl: SRC },
          { label: "MBTI", value: "INFP", sourceUrl: "" },
        ],
      }),
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as AdminMember;
    expect(body).toMatchObject({
      slug: "yunah",
      status: "draft",
      nameNative: "윤아",
      avatarUrl: "https://blob.test/media/a.webp",
    });
    expect(body.facts.map((f) => [f.label, f.sourceUrl])).toEqual([
      ["Height", SRC],
      ["MBTI", null],
    ]);
    expect(body.completeness).toMatchObject({
      filled: 5,
      total: 10,
      ready: false,
    });
    expect(revalidate).toHaveBeenCalledWith([
      "members",
      "home",
      "member:yunah",
    ]);

    const listed = (await (await list()).json()) as { items: AdminMember[] };
    expect(listed.items.map((m) => m.slug)).toEqual(["yunah"]);
  });

  it.each([
    ["a bad slug", { slug: "Yunah!" }],
    ["a missing stage name", { slug: "x", stageName: "  " }],
    ["a bad color", { slug: "x", colorHex: "pink" }],
    ["an impossible date", { slug: "x", birthDate: "2004-02-31" }],
    ["an unknown status", { slug: "x", status: "live" }],
    [
      "a fact with no value",
      { slug: "x", facts: [{ label: "Height", value: " " }] },
    ],
    [
      "a fact source that is not http(s)",
      {
        slug: "x",
        facts: [{ label: "A", value: "B", sourceUrl: "javascript:alert(1)" }],
      },
    ],
    ["an avatar id that is not a uuid", { slug: "x", avatarId: "nope" }],
  ])("answers 400 for %s", async (_name, over) => {
    const res = await create(json("POST", { ...base, ...over }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(typeof body.error).toBe("string");
    expect(body.issues.length).toBeGreaterThan(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON", async () => {
    const res = await create(
      new Request("http://test", { method: "POST", body: "not json" }),
    );
    expect(res.status).toBe(400);
  });

  it("answers 409 for a taken slug and does not revalidate", async () => {
    await add({ slug: "yunah" });
    vi.mocked(revalidate).mockReset();
    const res = await create(json("POST", { ...base, slug: "yunah" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "That slug is already used by another member.",
    });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 409 when a member is created published with an unsourced fact, and saves nothing", async () => {
    const res = await create(
      json("POST", {
        ...base,
        slug: "yunah",
        status: "published",
        facts: [{ label: "Height", value: "165 cm" }],
      }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/source URL/);
    expect((await pg.query("select 1 from members")).rows).toHaveLength(0);
  });
});

describe("GET /api/admin/members/[id]", () => {
  it("returns the member with its facts", async () => {
    const m = await add({
      slug: "minju",
      facts: [{ label: "MBTI", value: "ISTP" }],
    });
    const res = await detail(new Request("http://test"), ctx(m.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: m.id,
      slug: "minju",
      facts: [{ label: "MBTI" }],
    });
  });

  it.each([MISSING, "not-a-uuid"])("answers 404 for %s", async (id) => {
    expect((await detail(new Request("http://test"), ctx(id))).status).toBe(
      404,
    );
  });
});

describe("PATCH /api/admin/members/[id]", () => {
  it("updates fields and facts and revalidates the slug once when it did not change", async () => {
    const m = await add({
      slug: "moka",
      facts: [{ label: "Height", value: "160" }],
    });
    vi.mocked(revalidate).mockReset();
    const res = await patch(
      json("PATCH", {
        bio: "Hello",
        facts: [{ label: "MBTI", value: "ENFP", sourceUrl: SRC }],
      }),
      ctx(m.id),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as AdminMember;
    expect(body.bio).toBe("Hello");
    expect(body.facts.map((f) => f.label)).toEqual(["MBTI"]);
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(vi.mocked(revalidate).mock.calls[0][0]).toEqual([
      "members",
      "home",
      "member:moka",
    ]);
  });

  it("revalidates both the old and the new slug when the slug changed", async () => {
    const m = await add({ slug: "moka" });
    vi.mocked(revalidate).mockReset();
    const res = await patch(json("PATCH", { slug: "moka-2" }), ctx(m.id));
    expect(res.status).toBe(200);
    expect(vi.mocked(revalidate).mock.calls[0][0]).toEqual([
      "members",
      "home",
      "member:moka-2",
      "member:moka",
    ]);
  });

  it("publishes once every fact has a source", async () => {
    const m = await add({
      slug: "iroha",
      facts: [{ label: "Height", value: "157" }],
    });
    vi.mocked(revalidate).mockReset();

    const blocked = await patch(
      json("PATCH", { status: "published" }),
      ctx(m.id),
    );
    expect(blocked.status).toBe(409);
    expect((await blocked.json()).error).toMatch(/source URL/);
    expect(revalidate).not.toHaveBeenCalled();

    const ok = await patch(
      json("PATCH", {
        status: "published",
        facts: [{ label: "Height", value: "157", sourceUrl: SRC }],
      }),
      ctx(m.id),
    );
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as AdminMember).status).toBe("published");
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("answers 409 for a taken slug", async () => {
    await add({ slug: "a" });
    const b = await add({ slug: "b", stageName: "B" });
    const res = await patch(json("PATCH", { slug: "a" }), ctx(b.id));
    expect(res.status).toBe(409);
    expect(revalidate).toHaveBeenCalledTimes(2); // only the two creates
  });

  it.each([
    ["an empty body", {}],
    ["a bad slug", { slug: "Bad Slug" }],
    ["a bad color", { colorHex: "#12345" }],
    ["a null stage name", { stageName: null }],
    [
      "a fact source that is not a URL",
      { facts: [{ label: "A", value: "B", sourceUrl: "nope" }] },
    ],
    ["duplicate positions", { position: ["Vocal", "Vocal"] }],
  ])("answers 400 for %s", async (_name, body) => {
    const m = await add({ slug: "yunah" });
    vi.mocked(revalidate).mockReset();
    const res = await patch(json("PATCH", body), ctx(m.id));
    expect(res.status).toBe(400);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it.each([MISSING, "not-a-uuid"])("answers 404 for %s", async (id) => {
    const res = await patch(json("PATCH", { bio: "x" }), ctx(id));
    expect(res.status).toBe(404);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/admin/members/[id]", () => {
  it("deletes a draft member and revalidates its tags", async () => {
    const m = await add({ slug: "gone", facts: [{ label: "A", value: "B" }] });
    vi.mocked(revalidate).mockReset();
    const res = await remove(new Request("http://test"), ctx(m.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(vi.mocked(revalidate).mock.calls[0][0]).toEqual([
      "members",
      "home",
      "member:gone",
    ]);
    expect((await pg.query("select 1 from member_facts")).rows).toHaveLength(0);
  });

  it("answers 409 for a published member until it is archived", async () => {
    const m = await add({ slug: "live", status: "published" });
    vi.mocked(revalidate).mockReset();
    const res = await remove(new Request("http://test"), ctx(m.id));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "Archive this member before deleting it.",
    });
    expect(revalidate).not.toHaveBeenCalled();

    await patch(json("PATCH", { status: "archived" }), ctx(m.id));
    expect((await remove(new Request("http://test"), ctx(m.id))).status).toBe(
      200,
    );
  });

  it.each([MISSING, "not-a-uuid"])("answers 404 for %s", async (id) => {
    expect((await remove(new Request("http://test"), ctx(id))).status).toBe(
      404,
    );
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("PUT /api/admin/members/reorder", () => {
  it("saves the order and revalidates the list and the home page", async () => {
    const a = await add({ slug: "a", stageName: "A" });
    const b = await add({ slug: "b", stageName: "B" });
    vi.mocked(revalidate).mockReset();
    const res = await reorder(json("PUT", { ids: [b.id, a.id] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(revalidate).toHaveBeenCalledWith(["members", "home"]);
    const listed = (await (await list()).json()) as { items: AdminMember[] };
    expect(listed.items.map((m) => m.slug)).toEqual(["b", "a"]);
  });

  it("answers 409 for a stale list and changes nothing", async () => {
    const a = await add({ slug: "a", stageName: "A" });
    await add({ slug: "b", stageName: "B" });
    vi.mocked(revalidate).mockReset();
    const res = await reorder(json("PUT", { ids: [a.id] }));
    expect(res.status).toBe(409);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it.each([
    ["no ids", { ids: [] }],
    ["duplicate ids", { ids: [MISSING, MISSING] }],
    ["an id that is not a uuid", { ids: ["x"] }],
    ["a missing field", {}],
  ])("answers 400 for %s", async (_name, body) => {
    expect((await reorder(json("PUT", body))).status).toBe(400);
  });
});
