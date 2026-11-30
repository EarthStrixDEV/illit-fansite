import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { importImages } from "@/scripts/content/images";
import { seed } from "@/scripts/seed-core";
import { createMigratedDb } from "../db/helpers";

// Synthetic fixtures: these rows exist only in the tests and never in data/content/images.json.
const base = {
  mimeType: "image/jpeg",
  width: 1200,
  height: 800,
  kind: "photos",
  takenOn: "2024-03-29",
  caption: null,
  licenceName: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
};
const img = (name: string, extra: Record<string, unknown> = {}) => ({
  ...base,
  file: `/images/commons/${name}.jpg`,
  path: `commons/${name}.jpg`,
  alt: `Test photo ${name}.`,
  credit: "Jane Doe / Wikimedia Commons / CC BY 4.0",
  sourceUrl: `https://commons.wikimedia.org/wiki/File:${name}.jpg`,
  subjects: ["group"],
  use: "gallery",
  ...extra,
});

const FIXTURE = [
  img("yunah-solo-avatar", { subjects: ["yunah"], use: "avatar" }),
  img("yunah-solo-cover", { subjects: ["yunah"], use: "cover" }),
  img("minju-solo-gallery", {
    subjects: ["minju"],
    use: "gallery",
    caption: "Minju at a fan event.",
  }),
  img("pair-avatar", { subjects: ["moka", "iroha"], use: "avatar" }),
  img("group-gallery", { subjects: ["group"], use: "gallery" }),
];

let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
let dir: string;
let n = 0;

beforeAll(async () => {
  pg = await createMigratedDb();
  db = drizzle(pg, { schema });
});
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate photos, media, members cascade");
  await seed(db);
  dir = await mkdtemp(path.join(tmpdir(), `content-images-${n++}-`));
});

async function put(data: unknown) {
  await writeFile(path.join(dir, "images.json"), JSON.stringify(data));
}
const member = async (slug: string) =>
  (
    await db.select().from(schema.members).where(eq(schema.members.slug, slug))
  )[0];

describe("data/content/images.json", () => {
  it("is valid and imports on a seeded database (empty when nothing qualifies)", async () => {
    const r = await importImages(db);
    expect(r.updated).toBe(0);
    const rows = await db.select().from(schema.media);
    expect(rows).toHaveLength(r.created);
    for (const row of rows) {
      expect(row.license).toBe("licensed");
      expect(row.url.startsWith("/images/commons/")).toBe(true);
      expect(row.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    }
  });
});

describe("importImages", () => {
  it("does nothing when the file is missing", async () => {
    expect(await importImages(db, dir)).toEqual({ created: 0, updated: 0 });
  });

  it("creates licensed media rows with the credit and source", async () => {
    await put(FIXTURE);
    expect(await importImages(db, dir)).toEqual({ created: 5, updated: 0 });
    const [row] = await db
      .select()
      .from(schema.media)
      .where(eq(schema.media.path, "commons/minju-solo-gallery.jpg"));
    expect(row).toMatchObject({
      url: "/images/commons/minju-solo-gallery.jpg",
      mimeType: "image/jpeg",
      width: 1200,
      height: 800,
      kind: "photos",
      license: "licensed",
      credit: "Jane Doe / Wikimedia Commons / CC BY 4.0",
      sourceUrl:
        "https://commons.wikimedia.org/wiki/File:minju-solo-gallery.jpg",
    });
  });

  it("links avatar/cover only for a single-member image, and only when the member has none", async () => {
    await put(FIXTURE);
    await importImages(db, dir);
    const yunah = await member("yunah");
    expect(yunah.avatarId).not.toBeNull();
    expect(yunah.coverId).not.toBeNull();
    expect(yunah.avatarId).not.toBe(yunah.coverId);
    for (const slug of ["minju", "moka", "iroha", "wonhee"]) {
      const m = await member(slug);
      expect(m.avatarId).toBeNull();
      expect(m.coverId).toBeNull();
    }

    // A second avatar candidate does not replace the one already set.
    const before = yunah.avatarId;
    await put([
      ...FIXTURE,
      img("yunah-solo-avatar-2", { subjects: ["yunah"], use: "avatar" }),
    ]);
    await importImages(db, dir);
    expect((await member("yunah")).avatarId).toBe(before);
  });

  it("adds draft photos for gallery images with member ids, caption and date", async () => {
    await put(FIXTURE);
    await importImages(db, dir);
    const rows = await db
      .select({
        path: schema.media.path,
        memberIds: schema.photos.memberIds,
        caption: schema.photos.caption,
        takenOn: schema.photos.takenOn,
        status: schema.photos.status,
      })
      .from(schema.photos)
      .innerJoin(schema.media, eq(schema.media.id, schema.photos.mediaId));
    expect(rows.map((r) => r.path).sort()).toEqual([
      "commons/group-gallery.jpg",
      "commons/minju-solo-gallery.jpg",
    ]);
    const minju = rows.find(
      (r) => r.path === "commons/minju-solo-gallery.jpg",
    )!;
    expect(minju.memberIds).toEqual([(await member("minju")).id]);
    expect(minju.caption).toBe("Minju at a fan event.");
    expect(minju.takenOn).toBe("2024-03-29");
    expect(rows.every((r) => r.status === "draft")).toBe(true);
    expect(
      rows.find((r) => r.path === "commons/group-gallery.jpg")!.memberIds,
    ).toEqual([]);
  });

  it("rerun adds nothing, and keeps editor changes to a photo", async () => {
    await put(FIXTURE);
    await importImages(db, dir);
    await db
      .update(schema.photos)
      .set({ status: "published", caption: "Edited by an editor" });
    expect(await importImages(db, dir)).toEqual({ created: 0, updated: 0 });
    expect(
      await pg.query("select count(*)::int as n from media"),
    ).toMatchObject({
      rows: [{ n: 5 }],
    });
    expect(
      await pg.query("select count(*)::int as n from photos"),
    ).toMatchObject({
      rows: [{ n: 2 }],
    });
    const rows = await db.select().from(schema.photos);
    expect(rows.every((r) => r.status === "published")).toBe(true);
    expect(rows.some((r) => r.caption === "Edited by an editor")).toBe(true);
  });

  it("updates a media row whose file data changed", async () => {
    await put([FIXTURE[4]]);
    await importImages(db, dir);
    await put([{ ...FIXTURE[4], alt: "A new description." }]);
    expect(await importImages(db, dir)).toEqual({ created: 0, updated: 1 });
    const [row] = await db.select().from(schema.media);
    expect(row.alt).toBe("A new description.");
  });

  it("never touches the status of members", async () => {
    // Publishing needs sourced facts (require_fact_sources trigger).
    await db
      .update(schema.memberFacts)
      .set({ sourceUrl: "https://example.com/source" });
    await db.update(schema.members).set({ status: "published" });
    await put(FIXTURE);
    await importImages(db, dir);
    const rows = await db
      .select({ s: schema.members.status })
      .from(schema.members);
    expect(rows.every((r) => r.s === "published")).toBe(true);
  });

  it("fails when a subject member is not in the database", async () => {
    await pg.exec("truncate members cascade");
    await put([FIXTURE[0]]);
    await expect(importImages(db, dir)).rejects.toThrow(/unknown member/);
    expect(await db.select().from(schema.media)).toHaveLength(0);
  });
});

describe("importImages rejects", () => {
  const rejects = async (row: unknown, message: RegExp | string) => {
    await put([row]);
    await expect(importImages(db, dir)).rejects.toThrow(message);
    expect(await db.select().from(schema.media)).toHaveLength(0);
  };

  it.each([
    ["CC BY-NC 4.0"],
    ["CC BY-ND 4.0"],
    ["GFDL"],
    ["All rights reserved"],
    ["Non-free"],
  ])("a %s licence", async (licenceName) => {
    await rejects(
      img("x", {
        licenceName,
        credit: `Jane Doe / Wikimedia Commons / ${licenceName}`,
      }),
      /Not an open licence/,
    );
  });

  it("accepts the open licences", async () => {
    for (const licenceName of ["CC BY-SA 3.0", "CC0 1.0", "Public domain"]) {
      await put([
        img("ok", {
          licenceName,
          credit: `Jane Doe / Wikimedia Commons / ${licenceName}`,
        }),
      ]);
      await expect(importImages(db, dir)).resolves.toBeDefined();
    }
  });

  it("a row with no source page", async () => {
    const row = img("x") as Record<string, unknown>;
    delete row.sourceUrl;
    await rejects(row, /sourceUrl/);
  });

  it("a source page that is not on Commons", async () => {
    await rejects(
      img("x", { sourceUrl: "https://example.com/photo.jpg" }),
      /Commons file page/,
    );
  });

  it("a credit that does not name Commons and the licence", async () => {
    await rejects(img("x", { credit: "Jane Doe" }), /credit must end with/);
  });

  it("a file outside /images/commons or a path that does not match", async () => {
    await rejects(img("x", { file: "/images/other/x.jpg" }), /file/);
    await rejects(img("x", { path: "commons/y.jpg" }), /path must be/);
  });

  it("a group mixed with a member, or an unknown subject", async () => {
    await rejects(
      img("x", { subjects: ["group", "yunah"] }),
      /cannot be combined/,
    );
    await rejects(img("x", { subjects: ["somebody"] }), /subjects/);
  });

  it("a duplicate path", async () => {
    await put([img("x"), img("x")]);
    await expect(importImages(db, dir)).rejects.toThrow(/Duplicate path/);
  });
});

afterAll(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});
