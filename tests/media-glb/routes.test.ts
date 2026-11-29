import type { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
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
import { MODEL_MIME } from "@/lib/city/types";
import { MAX_MODEL_BYTES } from "@/lib/media/blob";
import type {
  MediaDetail,
  MediaItem,
  MediaListResult,
} from "@/lib/media/types";
import { createMigratedDb } from "../db/helpers";
import { png } from "../media/images";
import { glb } from "./glb";

// --- mocks: sign-in, Blob and the Neon connection are replaced; everything else is real ---

const world = vi.hoisted(() => ({
  pg: null as unknown,
}));

vi.mock("@/lib/auth", () => ({
  // Same contract as lib/auth.ts checkRole; the route tests in tests/media cover who may call.
  checkRole: async () => ({
    ok: true,
    user: { id: "u-editor", role: "editor", isBanned: false },
  }),
}));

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
  await pg.exec(
    `insert into profiles (id, display_name, role) values ('u-editor', 'Editor', 'editor')`,
  );
}, 60_000);
afterAll(async () => {
  await pg.close();
});

let blobCount = 0;
beforeEach(async () => {
  await pg.exec(
    "truncate media, members, albums, photos, posts, events, hero_slides, city_spots cascade",
  );
  blobCount = 0;
  vi.mocked(put).mockReset();
  vi.mocked(del).mockReset();
  vi.mocked(put).mockImplementation((async (pathname: string) => {
    blobCount += 1;
    const dot = pathname.lastIndexOf(".");
    const path = `${pathname.slice(0, dot)}-r${blobCount}${pathname.slice(dot)}`;
    return { pathname: path, url: `https://blob.test/${path}` };
  }) as never);
});

// --- helpers ---

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

type FileArg = { bytes: Uint8Array; name: string; type: string };
function form(fields: Record<string, string>, file?: FileArg) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  if (file)
    f.set(
      "file",
      new File([file.bytes as BlobPart], file.name, { type: file.type }),
    );
  return f;
}
const post = (fields: Record<string, string>, file?: FileArg) =>
  upload(
    new Request("http://test/api/admin/media", {
      method: "POST",
      body: form(fields, file),
    }),
  );
const putFile = (id: string, file: FileArg) =>
  replace(
    new Request(`http://test/api/admin/media/${id}/file`, {
      method: "PUT",
      body: form({}, file),
    }),
    ctx(id),
  );
const patchJson = (id: string, body: unknown) =>
  patch(
    new Request(`http://test/api/admin/media/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    ctx(id),
  );

const model = (
  bytes: Uint8Array = glb(),
  name = "Cafe Building.GLB",
): FileArg => ({
  bytes,
  name,
  type: "model/gltf-binary",
});
const image: FileArg = {
  bytes: png(40, 30),
  name: "stage.png",
  type: "image/png",
};

const modelFields = { credit: "Fan Hub", kind: "models", license: "own" };
const imageFields = {
  credit: "Fan Hub",
  alt: "Yunah on stage",
  license: "own",
};

async function error(res: Response) {
  return ((await res.json()) as { error: string }).error;
}

async function uploadModel(over: Record<string, string> = {}) {
  const res = await post({ ...modelFields, ...over }, model());
  expect(res.status).toBe(201);
  return (await res.json()) as MediaItem;
}

// --- upload ---

describe("POST a .glb", () => {
  it("stores it under media/ as model/gltf-binary with no pixel size", async () => {
    const item = await uploadModel();
    expect(item).toMatchObject({
      kind: "models",
      mimeType: MODEL_MIME,
      width: null,
      height: null,
      alt: null,
      usageCount: 0,
    });
    expect(item.path).toMatch(/^media\/cafe-building-r\d+\.glb$/);
    expect(put).toHaveBeenCalledWith(
      "media/cafe-building.glb",
      expect.any(Buffer),
      { access: "public", addRandomSuffix: true, contentType: MODEL_MIME },
    );
  });

  it("needs no alt text: only a license of TODO flags it", async () => {
    expect((await uploadModel()).needsAttention).toBe(false);
    expect((await uploadModel({ license: "todo" })).needsAttention).toBe(true);
  });

  it("reads the type from the bytes, not from the client's name or type", async () => {
    const res = await post(modelFields, {
      bytes: glb(),
      name: "sneaky.png",
      type: "image/png",
    });
    expect(res.status).toBe(201);
    expect(((await res.json()) as MediaItem).path).toMatch(/\.glb$/);
  });

  it("accepts a file of exactly 4 MB", async () => {
    const res = await post(
      modelFields,
      model(glb({ totalBytes: MAX_MODEL_BYTES })),
    );
    expect(res.status).toBe(201);
  });
});

describe("POST rejects", () => {
  async function rejected(
    fields: Record<string, string>,
    file: FileArg,
    status: number,
  ) {
    const res = await post(fields, file);
    expect(res.status).toBe(status);
    expect(put).not.toHaveBeenCalled();
    expect(await db().select().from(schema.media)).toHaveLength(0);
    return error(res);
  }

  it("a wrong magic", async () => {
    const msg = await rejected(
      modelFields,
      model(glb({ magic: 0x12345678 })),
      415,
    );
    expect(msg).toMatch(/not a binary glTF/);
  });

  it("a wrong version", async () => {
    const msg = await rejected(modelFields, model(glb({ version: 1 })), 415);
    expect(msg).toMatch(/version 2/);
  });

  it("a length field that does not match the file size", async () => {
    for (const lengthDelta of [-4, 4]) {
      const msg = await rejected(modelFields, model(glb({ lengthDelta })), 415);
      expect(msg).toMatch(/length field/);
    }
  });

  it("a file cut short after the header", async () => {
    const whole = glb();
    const msg = await rejected(modelFields, model(whole.subarray(0, 14)), 415);
    expect(msg).toMatch(/too short/);
  });

  it("a first chunk that is not JSON", async () => {
    const msg = await rejected(
      modelFields,
      model(glb({ chunkType: 0x004e4942 })),
      415,
    );
    expect(msg).toMatch(/JSON chunk/);
  });

  it("a png renamed .glb", async () => {
    const msg = await rejected(
      modelFields,
      model(png(40, 30), "cafe.glb"),
      415,
    );
    expect(msg).toMatch(/image, not a \.glb/);
  });

  it("a .glb sent as kind photos, with a hint to pick 3D models", async () => {
    const msg = await rejected(
      { ...imageFields, kind: "photos" },
      model(),
      415,
    );
    expect(msg).toMatch(/3D models/);
  });

  it("a .glb sent with no kind (defaults to photos)", async () => {
    await rejected(imageFields, model(), 415);
  });

  it("an image sent as kind models", async () => {
    await rejected(modelFields, image, 415);
  });

  it("a model over 4 MB, saying why", async () => {
    const msg = await rejected(
      modelFields,
      model(glb({ totalBytes: MAX_MODEL_BYTES + 4 })),
      413,
    );
    expect(msg).toMatch(/larger than 4 MB/);
  });

  it("an empty file", async () => {
    await rejected(modelFields, model(new Uint8Array(0)), 400);
  });

  it("an image without alt text, as before", async () => {
    const res = await post({ credit: "Fan Hub", kind: "covers" }, image);
    expect(res.status).toBe(400);
    expect(put).not.toHaveBeenCalled();
  });
});

describe("images still upload", () => {
  it("as photos by default", async () => {
    const res = await post(imageFields, image);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      kind: "photos",
      mimeType: "image/png",
      width: 40,
      height: 30,
    });
  });
});

// --- list, detail, patch, replace, delete ---

describe("library with models", () => {
  it("lists a model under the 3D models filter and counts attention without alt text", async () => {
    const ok = await uploadModel();
    const todo = await uploadModel({ license: "todo" });
    await post({ ...imageFields, kind: "photos" }, image);
    // An image with alt text missing, created straight in the database.
    await db().insert(schema.media).values({
      path: "media/no-alt.png",
      url: "https://blob.test/media/no-alt.png",
      mimeType: "image/png",
      credit: "x",
      license: "own",
    });

    const models = (await (
      await list(new Request("http://test/api/admin/media?kind=models"))
    ).json()) as MediaListResult;
    expect(models.items.map((i) => i.id).sort()).toEqual(
      [ok.id, todo.id].sort(),
    );
    // todo model + image without alt; the model without alt is fine.
    expect(models.needAttention).toBe(2);
  });

  it("lists the city spot that uses a model", async () => {
    const item = await uploadModel();
    const [spot] = await db()
      .insert(schema.citySpots)
      .values({ name: "Cafe", posX: 1, posY: 1, posZ: 0, modelId: item.id })
      .returning();

    const res = await detail(new Request("http://test/x"), ctx(item.id));
    const body = (await res.json()) as MediaDetail;
    expect(body.usageCount).toBe(1);
    expect(body.usage).toEqual([
      {
        entity: "city_spot",
        id: spot.id,
        label: "Cafe (model)",
        href: "/admin/media",
      },
    ]);
  });

  it("refuses to delete a model that a spot uses, and deletes the Blob otherwise", async () => {
    const item = await uploadModel();
    const [spot] = await db()
      .insert(schema.citySpots)
      .values({ name: "Cafe", posX: 1, posY: 1, posZ: 0, modelId: item.id })
      .returning();
    expect(
      (await remove(new Request("http://test/x"), ctx(item.id))).status,
    ).toBe(409);
    expect(del).not.toHaveBeenCalled();

    await db().delete(schema.citySpots).where(eq(schema.citySpots.id, spot.id));
    expect(
      (await remove(new Request("http://test/x"), ctx(item.id))).status,
    ).toBe(200);
    expect(del).toHaveBeenCalledWith(item.url);
  });
});

describe("PATCH kind", () => {
  it("keeps a model a model and an image an image", async () => {
    const m = await uploadModel();
    const res = await patchJson(m.id, { kind: "photos" });
    expect(res.status).toBe(400);
    expect(await error(res)).toMatch(/3D models/);

    const i = (await (await post(imageFields, image)).json()) as MediaItem;
    expect((await patchJson(i.id, { kind: "models" })).status).toBe(400);
    expect((await patchJson(i.id, { kind: "covers" })).status).toBe(200);
  });

  it("edits a model's license and credit without alt text", async () => {
    const m = await uploadModel({ license: "todo" });
    const res = await patchJson(m.id, { license: "press", credit: "Studio" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      license: "press",
      credit: "Studio",
      needsAttention: false,
    });
  });

  it("404 for an unknown file even with a kind", async () => {
    const res = await patchJson("00000000-0000-0000-0000-000000000000", {
      kind: "models",
    });
    expect(res.status).toBe(404);
  });
});

describe("PUT replace", () => {
  it("swaps a model for another .glb and keeps the id", async () => {
    const m = await uploadModel();
    const res = await putFile(m.id, model(glb({ totalBytes: 64 }), "new.glb"));
    expect(res.status).toBe(200);
    const item = (await res.json()) as MediaItem;
    expect(item).toMatchObject({
      id: m.id,
      kind: "models",
      mimeType: MODEL_MIME,
    });
    expect(item.url).not.toBe(m.url);
    expect(del).toHaveBeenCalledWith(m.url);
  });

  it("refuses an image for a model, and a .glb for an image", async () => {
    const m = await uploadModel();
    expect((await putFile(m.id, image)).status).toBe(415);

    const i = (await (await post(imageFields, image)).json()) as MediaItem;
    expect((await putFile(i.id, model())).status).toBe(415);
    expect(del).not.toHaveBeenCalled();
  });
});
