import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import * as schema from "@/lib/db/schema";
import { createMigratedDb } from "../db/helpers";
import { avif, gif, png, svg } from "./images";

// --- mocks: sign-in, Blob and the Neon connection are replaced; everything else is real ---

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
  const schema = await import("@/lib/db/schema");
  const { drizzle } = await import("drizzle-orm/pglite");
  return {
    withUser: (_id: string | null, fn: (db: unknown) => unknown) =>
      fn(drizzle(world.pg as PGlite, { schema })),
  };
});

vi.mock("@vercel/blob", () => ({ put: vi.fn(), del: vi.fn() }));
import { del, put } from "@vercel/blob";

// --- routes under test ---

import { GET as list, POST as upload } from "@/app/api/admin/media/route";
import {
  DELETE as remove,
  GET as detail,
  PATCH as patch,
} from "@/app/api/admin/media/[id]/route";
import { PUT as replace } from "@/app/api/admin/media/[id]/file/route";

let pg: PGlite;
const db = () => drizzle(pg, { schema });

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await pg.exec(`insert into profiles (id, display_name, role) values
    ('u-editor', 'Editor', 'editor'), ('u-fan', 'Fan', 'fan')`);
}, 60_000);
afterAll(async () => {
  await pg.close();
});

let blobCount = 0;
beforeEach(async () => {
  await pg.exec(
    "truncate media, members, albums, photos, posts, events, hero_slides, city_spots cascade",
  );
  world.user = { id: "u-editor", role: "editor", isBanned: false };
  blobCount = 0;
  vi.mocked(put).mockReset();
  vi.mocked(del).mockReset();
  // Like Vercel Blob with addRandomSuffix: the pathname gets a random part.
  vi.mocked(put).mockImplementation((async (pathname: string) => {
    blobCount += 1;
    const dot = pathname.lastIndexOf(".");
    const path = `${pathname.slice(0, dot)}-r${blobCount}${pathname.slice(dot)}`;
    return { pathname: path, url: `https://blob.test/${path}` };
  }) as never);
});

// --- helpers ---

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const MISSING = "00000000-0000-0000-0000-000000000000";

function form(
  fields: Record<string, string>,
  file?: { bytes: Uint8Array; name: string; type: string },
) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  if (file)
    f.set(
      "file",
      new File([file.bytes as BlobPart], file.name, { type: file.type }),
    );
  return f;
}
const post = (body: FormData) =>
  new Request("http://test/api/admin/media", { method: "POST", body });
const good = { alt: "Yunah on stage", credit: "Belift Lab press kit" };
const goodFile = {
  bytes: png(40, 30),
  name: "Stage Photo.PNG",
  type: "image/png",
};

async function seedFile(over: Partial<typeof schema.media.$inferInsert> = {}) {
  const [row] = await db()
    .insert(schema.media)
    .values({
      path: "media/seed.jpg",
      url: "https://blob.test/media/seed.jpg",
      mimeType: "image/jpeg",
      width: 10,
      height: 10,
      alt: "seed",
      credit: "seed",
      license: "own",
      ...over,
    })
    .returning();
  return row;
}

describe("access", () => {
  const calls: [string, () => Promise<Response>][] = [
    ["GET list", () => list(new Request("http://test/api/admin/media"))],
    ["POST upload", () => upload(post(form(good, goodFile)))],
    ["GET one", () => detail(new Request("http://test/x"), ctx(MISSING))],
    [
      "PATCH",
      () =>
        patch(
          new Request("http://test/x", {
            method: "PATCH",
            body: '{"alt":"x"}',
          }),
          ctx(MISSING),
        ),
    ],
    [
      "DELETE",
      () =>
        remove(
          new Request("http://test/x", { method: "DELETE" }),
          ctx(MISSING),
        ),
    ],
    [
      "PUT file",
      () =>
        replace(
          new Request("http://test/x", {
            method: "PUT",
            body: form({}, goodFile),
          }),
          ctx(MISSING),
        ),
    ],
  ];

  it.each(calls)("%s: 401 when signed out", async (_n, call) => {
    world.user = null;
    expect((await call()).status).toBe(401);
    expect(put).not.toHaveBeenCalled();
  });

  it.each(calls)("%s: 403 for a fan", async (_n, call) => {
    world.user = { id: "u-fan", role: "fan", isBanned: false };
    expect((await call()).status).toBe(403);
    expect(put).not.toHaveBeenCalled();
  });

  it("403 for a banned editor", async () => {
    world.user = { id: "u-editor", role: "editor", isBanned: true };
    expect((await calls[0][1]()).status).toBe(403);
  });
});

describe("POST /api/admin/media", () => {
  it("stores the file in Blob under media/ and saves its width and height", async () => {
    const res = await upload(
      post(
        form(
          {
            ...good,
            kind: "covers",
            license: "press",
            source_url: "https://example.com/kit",
          },
          goodFile,
        ),
      ),
    );
    expect(res.status).toBe(201);
    const item = await res.json();
    expect(item).toMatchObject({
      width: 40,
      height: 30,
      mimeType: "image/png",
      alt: good.alt,
      credit: good.credit,
      kind: "covers",
      license: "press",
      sourceUrl: "https://example.com/kit",
      uploadedBy: "u-editor",
      usageCount: 0,
      needsAttention: false,
    });
    expect(item.path).toMatch(/^media\/stage-photo.*\.png$/);

    expect(put).toHaveBeenCalledTimes(1);
    expect(vi.mocked(put).mock.calls[0][2]).toMatchObject({
      access: "public",
      addRandomSuffix: true,
    });
    const [row] = await db().select().from(schema.media);
    expect(row).toMatchObject({
      id: item.id,
      width: 40,
      height: 30,
      url: item.url,
    });
  });

  it("accepts avif", async () => {
    const res = await upload(
      post(
        form(good, { bytes: avif(64, 48), name: "a.avif", type: "image/avif" }),
      ),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      mimeType: "image/avif",
      width: 64,
      height: 48,
    });
  });

  it("defaults kind to photos and license to todo, and flags it for attention", async () => {
    const res = await upload(
      post(form(good, { bytes: gif(8, 6), name: "a.gif", type: "image/gif" })),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      kind: "photos",
      license: "todo",
      needsAttention: true,
      width: 8,
      height: 6,
      mimeType: "image/gif",
    });
  });

  it.each([
    ["alt missing", { credit: "c" }],
    ["alt blank", { alt: "   ", credit: "c" }],
    ["credit missing", { alt: "a" }],
    ["credit blank", { alt: "a", credit: " " }],
    ["source_url not http(s)", { ...good, source_url: "javascript:alert(1)" }],
    ["source_url not a URL", { ...good, source_url: "nope" }],
    ["unknown kind", { ...good, kind: "videos" }],
    ["unknown license", { ...good, license: "free-for-all" }],
  ])("400 when %s", async (_n, fields) => {
    const res = await upload(post(form(fields, goodFile)));
    expect(res.status).toBe(400);
    expect(put).not.toHaveBeenCalled();
    expect(await db().select().from(schema.media)).toHaveLength(0);
  });

  it("400 when there is no file", async () => {
    expect((await upload(post(form(good)))).status).toBe(400);
  });

  it("400 when the body is not multipart", async () => {
    const res = await upload(
      new Request("http://test/api/admin/media", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("415 for a type that is not allowed, whatever the client says it is", async () => {
    for (const file of [
      { bytes: svg, name: "x.svg", type: "image/svg+xml" },
      { bytes: svg, name: "x.png", type: "image/png" },
      { bytes: Buffer.from("hello"), name: "x.txt", type: "text/plain" },
      { bytes: Buffer.from("hello"), name: "x.jpg", type: "image/jpeg" },
    ]) {
      const res = await upload(post(form(good, file)));
      expect(res.status).toBe(415);
    }
    expect(put).not.toHaveBeenCalled();
    expect(await db().select().from(schema.media)).toHaveLength(0);
  });

  it("413 when the file is over 10 MB, and 10 MB itself is fine", async () => {
    const big = Buffer.concat([png(10, 10), Buffer.alloc(10 * 1024 * 1024)]);
    const res = await upload(
      post(form(good, { bytes: big, name: "big.png", type: "image/png" })),
    );
    expect(res.status).toBe(413);
    expect(put).not.toHaveBeenCalled();

    const exact = Buffer.concat([
      png(10, 10),
      Buffer.alloc(10 * 1024 * 1024 - 33),
    ]);
    expect(exact.length).toBe(10 * 1024 * 1024);
    const ok = await upload(
      post(form(good, { bytes: exact, name: "ok.png", type: "image/png" })),
    );
    expect(ok.status).toBe(201);
  });

  it("removes the Blob again when saving the row fails", async () => {
    await seedFile({ path: "media/stage-photo-r1.png" }); // the next upload gets this exact path
    await expect(upload(post(form(good, goodFile)))).rejects.toThrow();
    expect(del).toHaveBeenCalledWith(
      "https://blob.test/media/stage-photo-r1.png",
    );
  });
});

describe("GET /api/admin/media", () => {
  it("returns items and the attention count, filtered by q and kind", async () => {
    await seedFile({ path: "media/a.jpg", alt: "Stage", kind: "photos" });
    await seedFile({
      path: "media/b.jpg",
      alt: "Stage cover",
      kind: "covers",
      license: "todo",
    });
    await seedFile({ path: "media/c.jpg", alt: "Other" });

    const all = await (
      await list(new Request("http://test/api/admin/media"))
    ).json();
    expect(all.items).toHaveLength(3);
    expect(all.needAttention).toBe(1);

    const hit = await (
      await list(new Request("http://test/api/admin/media?q=stage&kind=covers"))
    ).json();
    expect(hit.items.map((i: { path: string }) => i.path)).toEqual([
      "media/b.jpg",
    ]);
    expect(hit.needAttention).toBe(1);
  });

  it("400 for an unknown kind", async () => {
    expect(
      (await list(new Request("http://test/api/admin/media?kind=videos")))
        .status,
    ).toBe(400);
  });
});

describe("/api/admin/media/[id]", () => {
  it("GET returns the file with where it is used", async () => {
    const file = await seedFile();
    await db()
      .insert(schema.posts)
      .values({ slug: "p", title: "Post", coverId: file.id });

    const res = await detail(new Request("http://test/x"), ctx(file.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: file.id,
      usageCount: 1,
      usage: [{ entity: "post", label: "Post (cover)", href: "/admin/blog" }],
    });
  });

  it("404 for an unknown or malformed id", async () => {
    expect(
      (await detail(new Request("http://test/x"), ctx(MISSING))).status,
    ).toBe(404);
    expect(
      (await detail(new Request("http://test/x"), ctx("not-a-uuid"))).status,
    ).toBe(404);
  });

  it("PATCH edits metadata", async () => {
    const file = await seedFile({ license: "todo" });
    const res = await patch(
      new Request("http://test/x", {
        method: "PATCH",
        body: JSON.stringify({
          license: "licensed",
          alt: "Better alt",
          sourceUrl: "https://example.com/s",
        }),
      }),
      ctx(file.id),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      license: "licensed",
      alt: "Better alt",
      sourceUrl: "https://example.com/s",
      needsAttention: false,
    });
  });

  it.each([
    ["empty body", "{}"],
    ["blank credit", '{"credit":"  "}'],
    ["bad url", '{"sourceUrl":"ftp://example.com"}'],
    ["bad license", '{"license":"mine"}'],
    ["not json", "nope"],
  ])("PATCH 400 for %s", async (_n, body) => {
    const file = await seedFile();
    const res = await patch(
      new Request("http://test/x", { method: "PATCH", body }),
      ctx(file.id),
    );
    expect(res.status).toBe(400);
  });

  it("DELETE answers 409 with the usage while the file is used, and keeps the row and the Blob", async () => {
    const file = await seedFile();
    await db()
      .insert(schema.events)
      .values({
        title: "Showcase",
        eventType: "concert",
        startsAt: new Date("2027-01-01T00:00:00Z"),
        posterId: file.id,
      });

    const res = await remove(
      new Request("http://test/x", { method: "DELETE" }),
      ctx(file.id),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).usage).toEqual([
      expect.objectContaining({
        entity: "event",
        label: "Showcase (poster)",
        href: "/admin/schedule",
      }),
    ]);
    expect(del).not.toHaveBeenCalled();
    expect(await db().select().from(schema.media)).toHaveLength(1);
  });

  it("DELETE removes the row, then the Blob", async () => {
    const file = await seedFile();
    const res = await remove(
      new Request("http://test/x", { method: "DELETE" }),
      ctx(file.id),
    );
    expect(res.status).toBe(200);
    expect(
      await db()
        .select()
        .from(schema.media)
        .where(eq(schema.media.id, file.id)),
    ).toHaveLength(0);
    expect(del).toHaveBeenCalledWith(file.url);
  });

  it("DELETE 404 for an unknown file", async () => {
    expect(
      (
        await remove(
          new Request("http://test/x", { method: "DELETE" }),
          ctx(MISSING),
        )
      ).status,
    ).toBe(404);
    expect(del).not.toHaveBeenCalled();
  });
});

describe("PUT /api/admin/media/[id]/file", () => {
  const put_ = (id: string, body: FormData) =>
    replace(new Request("http://test/x", { method: "PUT", body }), ctx(id));

  it("swaps the file, updates width, height and type, and deletes the old Blob", async () => {
    const file = await seedFile({ width: 10, height: 10 });
    await db().insert(schema.heroSlides).values({ imageId: file.id });

    const res = await put_(
      file.id,
      form({}, { bytes: gif(64, 48), name: "new.gif", type: "image/gif" }),
    );
    expect(res.status).toBe(200);
    const item = await res.json();
    expect(item).toMatchObject({
      id: file.id,
      width: 64,
      height: 48,
      mimeType: "image/gif",
      alt: "seed",
      usageCount: 1,
    });
    expect(item.url).not.toBe(file.url);
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith(file.url);

    const [row] = await db().select().from(schema.media);
    expect(row).toMatchObject({
      width: 64,
      height: 48,
      url: item.url,
      path: item.path,
    });
  });

  it("rejects a bad file without touching the old one", async () => {
    const file = await seedFile();
    const res = await put_(
      file.id,
      form({}, { bytes: svg, name: "x.svg", type: "image/svg+xml" }),
    );
    expect(res.status).toBe(415);
    expect(put).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect((await db().select().from(schema.media))[0].url).toBe(file.url);
  });

  it("400 without a file", async () => {
    const file = await seedFile();
    expect((await put_(file.id, form({}))).status).toBe(400);
  });

  it("404 for an unknown file, and the new Blob is removed again", async () => {
    const res = await put_(MISSING, form({}, goodFile));
    expect(res.status).toBe(404);
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/blob\.test\/media\//),
    );
  });
});
