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
import type { CityDb } from "@/lib/city/admin-queries";
import { createSpot } from "@/lib/city/admin-queries";
import { MAX_SPOTS, type AdminSpot } from "@/lib/city/admin-view";
import { createMigratedDb } from "../db/helpers";
import {
  EDITOR,
  EVENT,
  FAN,
  IMAGE,
  MEMBER,
  MEMBER_DRAFT,
  MODEL_MISSING,
  MODEL_OK,
  MODEL_OK2,
  MODEL_TODO,
  NOBODY,
  POST,
  insertSpot,
  seedBasics,
  withUserOn,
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
      fn: (db: CityDb) => Promise<unknown>,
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

import { GET as list, POST as create } from "@/app/api/admin/city/spots/route";
import {
  DELETE as remove,
  PATCH as patch,
} from "@/app/api/admin/city/spots/[id]/route";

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
  await pg.exec("truncate city_spots");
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
  new Request("http://test.local/api/admin/city/spots", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const spot = (over: Record<string, unknown> = {}) => ({
  name: "Sample Spot",
  posX: 5,
  posY: 5,
  ...over,
});
const created = async (body: Record<string, unknown>) =>
  (await (await create(json("POST", spot(body)))).json()) as AdminSpot;
const rowCount = async () =>
  (await pg.query<{ n: number }>("select count(*)::int n from city_spots"))
    .rows[0].n;

describe("who may use the API", () => {
  it("refuses a fan with 403 and a guest with 401 on every route, and changes nothing", async () => {
    const id = await insertSpot(pg);
    for (const user of [
      { id: FAN, role: "fan" as const, isBanned: false },
      null,
    ]) {
      world.user = user;
      const status = user ? 403 : 401;
      const responses = await Promise.all([
        list(),
        create(json("POST", spot())),
        patch(json("PATCH", { name: "Changed" }), ctx(id)),
        remove(new Request("http://test.local"), ctx(id)),
      ]);
      expect(responses.map((r) => r.status)).toEqual(Array(4).fill(status));
    }
    expect(await rowCount()).toBe(1);
    const { rows } = await pg.query("select name from city_spots");
    expect(rows).toEqual([{ name: "Sample Spot" }]);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("lets an editor in", async () => {
    expect((await list()).status).toBe(200);
  });

  it("the database refuses a fan's write even if the route check were skipped", async () => {
    await expect(
      withUserOn(pg, FAN, (db) =>
        createSpot(db, {
          name: "Sample",
          description: null,
          posX: 1,
          posY: 1,
          posZ: 0,
          scale: 1,
          colorHex: null,
          modelId: null,
          linkType: null,
          linkId: null,
          linkUrl: null,
          status: "draft",
        }),
      ),
    ).rejects.toThrow();
    expect(await rowCount()).toBe(0);
  });
});

describe("create", () => {
  it("saves a plain draft with defaults and revalidates the city and home after the commit", async () => {
    const res = await create(
      json("POST", {
        name: "  Sample Plaza  ",
        description: "",
        posX: 2.5,
        posY: 7.5,
        colorHex: "",
      }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      name: "Sample Plaza",
      description: null,
      posX: 2.5,
      posY: 7.5,
      posZ: 0,
      scale: 1,
      colorHex: null,
      modelId: null,
      model: null,
      linkType: null,
      linkId: null,
      linkUrl: null,
      status: "draft",
    });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith([TAG.city, TAG.home]);
    // Revalidating before the commit would let a visitor re-render the old data and cache it.
    expect(world.log).toEqual(["commit", "revalidate"]);
  });

  it("keeps a licensed model, a member link and a published status", async () => {
    const s = await created({
      modelId: MODEL_OK,
      linkType: "member",
      linkId: MEMBER,
      colorHex: "#b8c8ff",
      posZ: 1.5,
      scale: 2,
      status: "published",
    });
    expect(s).toMatchObject({
      modelId: MODEL_OK,
      model: { id: MODEL_OK, name: "sample-a.glb", credit: "Sample Studio" },
      linkType: "member",
      linkId: MEMBER,
      colorHex: "#b8c8ff",
      posZ: 1.5,
      scale: 2,
      status: "published",
    });
  });

  it("accepts the edges of the grid and of the scale", async () => {
    for (const body of [
      { posX: 0, posY: 0, posZ: 0, scale: 0.1 },
      { posX: 10, posY: 10, posZ: 10, scale: 10 },
    ])
      expect((await create(json("POST", spot(body)))).status).toBe(201);
  });

  it.each([
    ["x below the grid", { posX: -0.1 }],
    ["x above the grid", { posX: 10.1 }],
    ["y below the grid", { posY: -1 }],
    ["y above the grid", { posY: 11 }],
    ["height below the ground", { posZ: -0.5 }],
    ["height above 10", { posZ: 10.5 }],
    ["scale of zero", { scale: 0 }],
    ["scale below 0.1", { scale: 0.05 }],
    ["scale above 10", { scale: 10.5 }],
    ["x as text", { posX: "5" }],
    ["a missing name", { name: undefined }],
    ["a blank name", { name: "   " }],
    ["a name over the limit", { name: "x".repeat(61) }],
    ["a description over the limit", { description: "x".repeat(201) }],
    ["a color that is not hex", { colorHex: "blue" }],
    ["a short hex color", { colorHex: "#FFF" }],
    ["an unknown status", { status: "archived" }],
    ["an unknown link type", { linkType: "page" }],
    ["a link id that is not a uuid", { linkType: "member", linkId: "nope" }],
  ])("rejects %s with 400", async (_name, over) => {
    const res = await create(json("POST", spot(over)));
    expect(res.status).toBe(400);
    expect(await rowCount()).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("rejects a missing position and a body that is not JSON", async () => {
    expect((await create(json("POST", { name: "Sample" }))).status).toBe(400);
    const res = await create(
      new Request("http://test.local", { method: "POST", body: "{" }),
    );
    expect(res.status).toBe(400);
  });

  it("refuses the 41st spot with 409", async () => {
    for (let i = 0; i < MAX_SPOTS; i++)
      expect((await create(json("POST", spot()))).status).toBe(201);
    vi.mocked(revalidate).mockClear();
    const res = await create(json("POST", spot()));
    expect(res.status).toBe(409);
    expect(await rowCount()).toBe(MAX_SPOTS);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("model", () => {
  it("refuses an unlicensed model, a file that is not a .glb, and a missing file", async () => {
    for (const modelId of [MODEL_TODO, IMAGE, MODEL_MISSING]) {
      const res = await create(json("POST", spot({ modelId })));
      expect(res.status, modelId).toBe(400);
    }
    expect(await rowCount()).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("says why", async () => {
    const msg = async (modelId: string) =>
      (await (await create(json("POST", spot({ modelId })))).json()).error;
    expect(await msg(MODEL_TODO)).toMatch(/no license/i);
    expect(await msg(IMAGE)).toMatch(/not a \.glb/i);
    expect(await msg(MODEL_MISSING)).toMatch(/no longer exists/i);
  });

  it("refuses an unlicensed, missing or non-glb replacement and keeps the old model", async () => {
    const s = await created({ modelId: MODEL_OK });
    for (const modelId of [MODEL_TODO, IMAGE, MODEL_MISSING])
      expect((await patch(json("PATCH", { modelId }), ctx(s.id))).status).toBe(
        400,
      );
    const { rows } = await pg.query("select model_id from city_spots");
    expect(rows).toEqual([{ model_id: MODEL_OK }]);
  });

  it("swaps to another licensed model and back to a plain building", async () => {
    const s = await created({ modelId: MODEL_OK });
    let res = await patch(json("PATCH", { modelId: MODEL_OK2 }), ctx(s.id));
    expect(((await res.json()) as AdminSpot).model?.name).toBe("sample-b.glb");
    res = await patch(json("PATCH", { modelId: null }), ctx(s.id));
    expect(await res.json()).toMatchObject({ modelId: null, model: null });
  });

  it("still unpublishes and renames a spot whose model lost its license", async () => {
    const id = await insertSpot(pg, {
      modelId: MODEL_TODO,
      status: "published",
    });
    // Renaming keeps the same model, so it is not looked at again; publishing again would be refused.
    let res = await patch(
      json("PATCH", { name: "Renamed", modelId: MODEL_TODO }),
      ctx(id),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as AdminSpot).model?.license).toBe("todo");
    res = await patch(json("PATCH", { status: "draft" }), ctx(id));
    expect(res.status).toBe(200);
    res = await patch(json("PATCH", { status: "published" }), ctx(id));
    expect(res.status).toBe(400);
  });
});

describe("link", () => {
  it.each([
    ["member", MEMBER],
    ["member", MEMBER_DRAFT],
    ["event", EVENT],
    ["post", POST],
  ])(
    "accepts a published %s link to an existing target",
    async (linkType, linkId) => {
      expect(
        (
          await create(
            json("POST", spot({ linkType, linkId, status: "published" })),
          )
        ).status,
      ).toBe(201);
    },
  );

  it.each([
    ["member", NOBODY],
    ["event", NOBODY],
    ["post", NOBODY],
    // The id exists, but in another table.
    ["event", MEMBER],
    ["post", EVENT],
  ])(
    "refuses a published %s link whose target is not there",
    async (linkType, linkId) => {
      const res = await create(
        json("POST", spot({ linkType, linkId, status: "published" })),
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/no longer exists/i);
      expect(await rowCount()).toBe(0);
      expect(revalidate).not.toHaveBeenCalled();
    },
  );

  it("needs a target to publish a linked spot, but not to save a draft", async () => {
    for (const body of [
      { linkType: "member" },
      { linkType: "event", linkId: null },
      { linkType: "url" },
      { linkType: "url", linkUrl: "   " },
    ]) {
      const res = await create(
        json("POST", spot({ ...body, status: "published" })),
      );
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await rowCount()).toBe(0);
    expect(
      (
        await create(
          json("POST", spot({ linkType: "member", status: "draft" })),
        )
      ).status,
    ).toBe(201);
  });

  it("checks a published spot's target on the saved result, not just the body", async () => {
    const s = await created({ linkType: "member", status: "draft" });
    vi.mocked(revalidate).mockClear();
    // Publishing a spot whose link type has no target.
    let res = await patch(json("PATCH", { status: "published" }), ctx(s.id));
    expect(res.status).toBe(400);
    // Choosing a target that is gone, and then one that is there.
    res = await patch(json("PATCH", { linkId: NOBODY }), ctx(s.id));
    expect(res.status).toBe(400);
    res = await patch(
      json("PATCH", { linkId: MEMBER, status: "published" }),
      ctx(s.id),
    );
    expect(res.status).toBe(200);
    // A published spot cannot lose its target while it keeps the link type.
    res = await patch(json("PATCH", { linkId: null }), ctx(s.id));
    expect(res.status).toBe(400);
    // But it can drop the link altogether.
    res = await patch(json("PATCH", { linkType: null }), ctx(s.id));
    expect(await res.json()).toMatchObject({ linkType: null, linkId: null });
  });

  it("clears the part of the link the type does not use", async () => {
    const s = await created({ linkType: "member", linkId: MEMBER });
    let res = await patch(
      json("PATCH", { linkType: "url", linkUrl: "/music" }),
      ctx(s.id),
    );
    expect(await res.json()).toMatchObject({
      linkType: "url",
      linkId: null,
      linkUrl: "/music",
    });
    res = await patch(
      json("PATCH", { linkType: "post", linkId: POST }),
      ctx(s.id),
    );
    expect(await res.json()).toMatchObject({
      linkType: "post",
      linkId: POST,
      linkUrl: null,
    });
    // A no-link spot keeps neither, even if the body sends them.
    res = await create(
      json("POST", spot({ linkId: MEMBER, linkUrl: "/music" })),
    );
    expect(await res.json()).toMatchObject({
      linkType: null,
      linkId: null,
      linkUrl: null,
    });
  });
});

describe("link address", () => {
  const post = (linkUrl: string, status = "published") =>
    create(json("POST", spot({ linkType: "url", linkUrl, status })));

  it.each([
    "/",
    "/music",
    "/blog/sample-post?tab=a#top",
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
    "/\\evil.example.com",
    "/\t/evil.example.com",
    "mailto:someone@example.com",
    "music",
    "ftp://example.com",
    "https://",
    "/has space",
    `/${"a".repeat(2000)}`,
  ])("rejects %j, as a draft too", async (url) => {
    for (const status of ["published", "draft"]) {
      expect((await post(url, status)).status, status).toBe(400);
    }
    expect(await rowCount()).toBe(0);
  });

  it("refuses a bad address on update", async () => {
    const s = await created({ linkType: "url", linkUrl: "/music" });
    const res = await patch(
      json("PATCH", { linkUrl: "javascript:x" }),
      ctx(s.id),
    );
    expect(res.status).toBe(400);
    const { rows } = await pg.query("select link_url from city_spots");
    expect(rows).toEqual([{ link_url: "/music" }]);
  });
});

describe("update", () => {
  it("changes fields, keeps the rest, and revalidates the city and home after the commit", async () => {
    const s = await created({
      description: "Before",
      modelId: MODEL_OK,
      posZ: 2,
    });
    world.log = [];
    vi.mocked(revalidate).mockClear();

    const res = await patch(
      json("PATCH", {
        name: "After",
        posX: 9.5,
        scale: 3,
        colorHex: "#FFC8D8",
      }),
      ctx(s.id),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: s.id,
      name: "After",
      description: "Before",
      posX: 9.5,
      posY: 5,
      posZ: 2,
      scale: 3,
      colorHex: "#FFC8D8",
      modelId: MODEL_OK,
      status: "draft",
    });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith([TAG.city, TAG.home]);
    expect(world.log).toEqual(["commit", "revalidate"]);
  });

  it("clears optional fields with null or blank text", async () => {
    const s = await created({ description: "Sample", colorHex: "#FFC8D8" });
    const res = await patch(
      json("PATCH", { description: "  ", colorHex: null }),
      ctx(s.id),
    );
    expect(await res.json()).toMatchObject({
      description: null,
      colorHex: null,
    });
  });

  it("refuses values out of range and keeps the saved spot", async () => {
    const s = await created({ posX: 3 });
    vi.mocked(revalidate).mockClear();
    for (const body of [
      { posX: 11 },
      { posY: -1 },
      { posZ: 20 },
      { scale: 0 },
      { scale: 11 },
      { name: "" },
    ])
      expect(
        (await patch(json("PATCH", body), ctx(s.id))).status,
        JSON.stringify(body),
      ).toBe(400);
    expect(revalidate).not.toHaveBeenCalled();
    const { rows } = await pg.query("select pos_x, scale from city_spots");
    expect(rows).toEqual([{ pos_x: 3, scale: 1 }]);
  });

  it("publishes and unpublishes", async () => {
    const s = await created({});
    let res = await patch(json("PATCH", { status: "published" }), ctx(s.id));
    expect(((await res.json()) as AdminSpot).status).toBe("published");
    res = await patch(json("PATCH", { status: "draft" }), ctx(s.id));
    expect(((await res.json()) as AdminSpot).status).toBe("draft");
  });

  it("answers 404 for a spot that is not there, 400 for an empty or invalid body", async () => {
    expect(
      (await patch(json("PATCH", { name: "x" }), ctx(MISSING))).status,
    ).toBe(404);
    expect(
      (await patch(json("PATCH", { name: "x" }), ctx("not-a-uuid"))).status,
    ).toBe(404);
    const s = await created({});
    expect((await patch(json("PATCH", {}), ctx(s.id))).status).toBe(400);
    expect(
      (await patch(json("PATCH", { status: "nope" }), ctx(s.id))).status,
    ).toBe(400);
  });
});

describe("delete", () => {
  it("deletes a draft and a published spot, and revalidates after the commit", async () => {
    const draft = await insertSpot(pg);
    const live = await insertSpot(pg, { status: "published" });
    for (const id of [draft, live]) {
      world.log = [];
      vi.mocked(revalidate).mockClear();
      const res = await remove(new Request("http://test.local"), ctx(id));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ deleted: true });
      expect(revalidate).toHaveBeenCalledExactlyOnceWith([TAG.city, TAG.home]);
      expect(world.log).toEqual(["commit", "revalidate"]);
    }
    expect(await rowCount()).toBe(0);
  });

  it("answers 404 for a spot that is not there, without revalidating", async () => {
    const res = await remove(new Request("http://test.local"), ctx(MISSING));
    expect(res.status).toBe(404);
    expect(
      (await remove(new Request("http://test.local"), ctx("nope"))).status,
    ).toBe(404);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("frees a place when the city was full", async () => {
    const ids: string[] = [];
    for (let i = 0; i < MAX_SPOTS; i++) ids.push(await insertSpot(pg));
    expect((await create(json("POST", spot()))).status).toBe(409);
    await remove(new Request("http://test.local"), ctx(ids[0]));
    expect((await create(json("POST", spot()))).status).toBe(201);
  });
});

describe("list", () => {
  it("returns every spot by name, drafts included, with its model and the picker options", async () => {
    await insertSpot(pg, {
      name: "Beta",
      status: "published",
      modelId: MODEL_OK,
    });
    await insertSpot(pg, { name: "Alpha", status: "draft" });
    const { items, options } = (await (await list()).json()) as {
      items: AdminSpot[];
      options: {
        members: { id: string; name: string; status: string }[];
        events: { id: string; title: string; startsAt: string }[];
        posts: { id: string; title: string; status: string }[];
        models: { id: string; name: string }[];
      };
    };
    expect(items.map((s) => [s.name, s.status])).toEqual([
      ["Alpha", "draft"],
      ["Beta", "published"],
    ]);
    expect(items[1].model).toEqual({
      id: MODEL_OK,
      name: "sample-a.glb",
      credit: "Sample Studio",
      license: "own",
    });

    expect(options.members.map((m) => [m.name, m.status]).sort()).toEqual([
      ["Sample Member One", "published"],
      ["Sample Member Two", "draft"],
    ]);
    expect(options.events).toEqual([
      expect.objectContaining({
        id: EVENT,
        title: "Sample Event",
        startsAt: "2030-01-15T10:00:00.000Z",
      }),
    ]);
    expect(options.posts).toEqual([
      expect.objectContaining({
        id: POST,
        title: "Sample Post",
        status: "draft",
      }),
    ]);
    // Only licensed .glb files: not the unlicensed model, not the image.
    expect(options.models.map((m) => m.id).sort()).toEqual(
      [MODEL_OK, MODEL_OK2].sort(),
    );
  });

  it("lists a stored archived spot as a draft", async () => {
    await insertSpot(pg, { status: "archived" });
    const { items } = (await (await list()).json()) as { items: AdminSpot[] };
    expect(items[0].status).toBe("draft");
  });
});
