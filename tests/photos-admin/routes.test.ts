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
import type { AdminPhoto } from "@/lib/photos/admin-view";
import { createMigratedDb } from "../db/helpers";
import {
  ALBUM,
  MEMBER_A,
  MISSING,
  NO_ALT,
  READY,
  seedBasics,
  TODO_LICENSE,
} from "./helpers";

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
import { photoTags, revalidate } from "@/lib/cache";

// --- routes under test ---

import { GET as lookup, POST as create } from "@/app/api/admin/photos/route";
import {
  DELETE as remove,
  PATCH as patch,
} from "@/app/api/admin/photos/[id]/route";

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
  await pg.exec("truncate photos");
  world.user = { id: "u-editor", role: "editor", isBanned: false };
  vi.mocked(revalidate).mockReset();
});

// --- helpers ---

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) =>
  new Request("http://test/api/admin/photos", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const get = (query = "") => new Request(`http://test/api/admin/photos${query}`);
const count = async () => (await pg.query("select 1 from photos")).rows.length;

async function add(over: Record<string, unknown> = {}) {
  const res = await create(json("POST", { mediaId: READY, ...over }));
  expect(res.status).toBe(201);
  vi.mocked(revalidate).mockClear();
  return (await res.json()) as AdminPhoto;
}

describe("who may call", () => {
  const someId = ctx(MISSING);
  const calls: [string, () => Promise<Response>][] = [
    ["GET lookup", () => lookup(get(`?mediaId=${READY}`))],
    ["POST create", () => create(json("POST", { mediaId: READY }))],
    ["PATCH", () => patch(json("PATCH", { caption: "x" }), someId)],
    ["DELETE", () => remove(get(), someId)],
  ];

  it.each(calls)(
    "%s answers 401 to a guest and writes nothing",
    async (_n, call) => {
      world.user = null;
      const res = await call();
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
      expect(revalidate).not.toHaveBeenCalled();
      expect(await count()).toBe(0);
    },
  );

  it.each(calls)("%s answers 403 to a fan", async (_n, call) => {
    world.user = { id: "u-fan", role: "fan", isBanned: false };
    const res = await call();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
    expect(revalidate).not.toHaveBeenCalled();
    expect(await count()).toBe(0);
  });

  it("lets an admin in", async () => {
    world.user = { id: "u-editor", role: "admin", isBanned: false };
    expect((await lookup(get(`?mediaId=${READY}`))).status).toBe(200);
  });
});

describe("GET /api/admin/photos?mediaId=", () => {
  it("answers { photo: null } for a file that is not in Photo", async () => {
    const res = await lookup(get(`?mediaId=${READY}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ photo: null });
  });

  it("answers the photo once the file is in Photo", async () => {
    const photo = await add({ caption: "Hello" });
    const res = await lookup(get(`?mediaId=${READY}`));
    expect(await res.json()).toEqual({ photo });
  });

  it.each(["", "?mediaId=nope"])("answers 400 for %j", async (query) => {
    const res = await lookup(get(query));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });
});

describe("POST /api/admin/photos", () => {
  it("creates a photo, answers 201 and revalidates the photo tags", async () => {
    const res = await create(
      json("POST", {
        mediaId: READY,
        memberIds: [MEMBER_A],
        albumId: ALBUM,
        kind: "stage",
        caption: "Fan meeting",
        takenOn: "2026-03-15",
        status: "published",
      }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      mediaId: READY,
      memberIds: [MEMBER_A],
      albumId: ALBUM,
      kind: "stage",
      caption: "Fan meeting",
      takenOn: "2026-03-15",
      status: "published",
    });
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledWith(photoTags());
  });

  it.each([
    ["not JSON", "{"],
    ["no file", {}],
    ["a bad file id", { mediaId: "x" }],
    ["a duplicate member", { mediaId: READY, memberIds: [MEMBER_A, MEMBER_A] }],
    ["an unknown kind", { mediaId: READY, kind: "selfie" }],
    ["a bad date", { mediaId: READY, takenOn: "2026-02-31" }],
    ["an unknown status", { mediaId: READY, status: "live" }],
    [
      "a caption that is too long",
      { mediaId: READY, caption: "x".repeat(501) },
    ],
  ])("answers 400 for %s", async (_n, body) => {
    const res = await create(
      typeof body === "string"
        ? new Request("http://test", { method: "POST", body })
        : json("POST", body),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: expect.any(String),
      issues: expect.any(Array),
    });
    expect(revalidate).not.toHaveBeenCalled();
    expect(await count()).toBe(0);
  });

  it("answers 400 for an album that does not exist", async () => {
    const res = await create(
      json("POST", { mediaId: READY, albumId: MISSING }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/album/i);
    expect(revalidate).not.toHaveBeenCalled();
    expect(await count()).toBe(0);
  });

  it("answers 404 for a file that does not exist", async () => {
    const res = await create(json("POST", { mediaId: MISSING }));
    expect(res.status).toBe(404);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 409 when the file is already a photo", async () => {
    await add();
    const res = await create(json("POST", { mediaId: READY }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/already/i);
    expect(revalidate).not.toHaveBeenCalled();
    expect(await count()).toBe(1);
  });

  it("answers 409 naming what is missing when publishing a file without alt text", async () => {
    const res = await create(
      json("POST", { mediaId: NO_ALT, status: "published" }),
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.blockers).toEqual(["Alt text is missing"]);
    expect(body.error).toMatch(/alt text/i);
    expect(revalidate).not.toHaveBeenCalled();
    expect(await count()).toBe(0);
  });

  it("answers 409 naming the license when publishing a file whose license is TODO", async () => {
    const res = await create(
      json("POST", { mediaId: TODO_LICENSE, status: "published" }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/license/i);
  });

  it("saves the same file as a draft", async () => {
    const res = await create(
      json("POST", { mediaId: TODO_LICENSE, status: "draft" }),
    );
    expect(res.status).toBe(201);
  });
});

describe("PATCH /api/admin/photos/[id]", () => {
  it("updates the photo and revalidates the photo tags", async () => {
    const photo = await add({ caption: "Before" });
    const res = await patch(
      json("PATCH", { caption: "After", kind: "teaser", status: "published" }),
      ctx(photo.id),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: photo.id,
      caption: "After",
      kind: "teaser",
      status: "published",
    });
    expect(revalidate).toHaveBeenCalledWith(photoTags());
  });

  it("answers 404 for an unknown photo and for an id that is not a uuid", async () => {
    for (const id of [MISSING, "nope"]) {
      const res = await patch(json("PATCH", { caption: "x" }), ctx(id));
      expect(res.status).toBe(404);
    }
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 400 for an invalid body and an unknown album", async () => {
    const photo = await add();
    const bad = await patch(json("PATCH", { kind: "selfie" }), ctx(photo.id));
    expect(bad.status).toBe(400);
    const album = await patch(
      json("PATCH", { albumId: MISSING }),
      ctx(photo.id),
    );
    expect(album.status).toBe(400);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 409 when publishing a photo whose file has no alt text, and keeps it a draft", async () => {
    const photo = await add({ mediaId: NO_ALT });
    const res = await patch(
      json("PATCH", { status: "published" }),
      ctx(photo.id),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).blockers).toEqual(["Alt text is missing"]);
    expect(revalidate).not.toHaveBeenCalled();
    const { rows } = await pg.query("select status from photos");
    expect(rows).toEqual([{ status: "draft" }]);
  });
});

describe("DELETE /api/admin/photos/[id]", () => {
  it("removes the photo, keeps the file and revalidates the photo tags", async () => {
    const photo = await add();
    const res = await remove(get(), ctx(photo.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(await count()).toBe(0);
    expect(
      (await pg.query("select 1 from media where id = $1", [READY])).rows,
    ).toHaveLength(1);
    expect(revalidate).toHaveBeenCalledWith(photoTags());
  });

  it("answers 404 when there is nothing to remove", async () => {
    expect((await remove(get(), ctx(MISSING))).status).toBe(404);
    expect(revalidate).not.toHaveBeenCalled();
  });
});
