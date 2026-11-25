import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import {
  createMedia,
  deleteMedia,
  getMedia,
  getMediaUsage,
  listMedia,
  replaceMediaFile,
  updateMedia,
  type NewMedia,
} from "@/lib/media/queries";
import { createMigratedDb } from "../db/helpers";

let pg: PGlite;
const db = () => drizzle(pg, { schema });

beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(
    "insert into profiles (id, display_name, role) values ('u-editor', 'Editor', 'editor')",
  );
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec(
    "truncate media, members, albums, photos, posts, events, hero_slides, city_spots cascade",
  );
});

let n = 0;
function add(over: Partial<NewMedia> = {}) {
  n += 1;
  return createMedia(db(), {
    path: `media/file-${n}.jpg`,
    url: `https://blob.test/media/file-${n}.jpg`,
    mimeType: "image/jpeg",
    width: 800,
    height: 600,
    alt: `Alt ${n}`,
    credit: `Credit ${n}`,
    kind: "photos",
    license: "own",
    uploadedBy: "u-editor",
    ...over,
  });
}

describe("listMedia", () => {
  it("lists newest first", async () => {
    const a = await add();
    const b = await add();
    const c = await add();
    const { items } = await listMedia(db());
    expect(items.map((i) => i.id)).toEqual([c.id, b.id, a.id]);
  });

  it("searches path, alt and credit, ignoring case", async () => {
    const byPath = await add({ path: "media/sunset-stage.jpg" });
    const byAlt = await add({ alt: "A SUNSET over the stage" });
    const byCredit = await add({ credit: "Photo by Sunset Studio" });
    await add({ alt: "Unrelated", credit: "Someone" });

    const { items } = await listMedia(db(), { q: "sunset" });
    expect(items.map((i) => i.id).sort()).toEqual(
      [byPath.id, byAlt.id, byCredit.id].sort(),
    );
  });

  it("treats % and _ in the search text literally", async () => {
    const hit = await add({ alt: "100% sure" });
    await add({ alt: "plain" });
    expect(
      (await listMedia(db(), { q: "100%" })).items.map((i) => i.id),
    ).toEqual([hit.id]);
    expect((await listMedia(db(), { q: "_" })).items).toEqual([]);
  });

  it("filters by kind, alone and with a search", async () => {
    const cover = await add({ kind: "covers", alt: "Cover art" });
    await add({ kind: "photos", alt: "Cover shot" });
    await add({ kind: "graphics" });

    expect(
      (await listMedia(db(), { kind: "covers" })).items.map((i) => i.id),
    ).toEqual([cover.id]);
    expect(
      (await listMedia(db(), { kind: "covers", q: "cover" })).items,
    ).toHaveLength(1);
    expect(
      (await listMedia(db(), { kind: "graphics", q: "cover" })).items,
    ).toHaveLength(0);
  });

  it("counts files that need attention across the whole library, whatever the filter", async () => {
    await add(); // fine
    const todo = await add({ license: "todo", kind: "covers" });
    const noAlt = await add({ alt: null as unknown as string });
    const blankAlt = await add({ alt: "   " });

    const all = await listMedia(db());
    expect(all.needAttention).toBe(3);
    const flagged = all.items.filter((i) => i.needsAttention).map((i) => i.id);
    expect(flagged.sort()).toEqual([todo.id, noAlt.id, blankAlt.id].sort());

    // A filter narrows the items but not the badge.
    const filtered = await listMedia(db(), { kind: "graphics" });
    expect(filtered.items).toHaveLength(0);
    expect(filtered.needAttention).toBe(3);
  });
});

// One row per table that points at media, so a new reference column that is not listed in
// getMediaUsage shows up here (schema-drift tests cover the column list itself).
describe("getMediaUsage", () => {
  type Case = {
    entity: string;
    label: string;
    href: string;
    use: (mediaId: string) => Promise<unknown>;
  };
  const cases: Case[] = [
    {
      entity: "member",
      label: "Yunah (avatar)",
      href: "/admin/members",
      use: (id) =>
        db()
          .insert(schema.members)
          .values({
            slug: "yunah",
            stageName: "Yunah",
            colorHex: "#fff",
            avatarId: id,
          }),
    },
    {
      entity: "member",
      label: "Yunah (cover)",
      href: "/admin/members",
      use: (id) =>
        db()
          .insert(schema.members)
          .values({
            slug: "yunah",
            stageName: "Yunah",
            colorHex: "#fff",
            coverId: id,
          }),
    },
    {
      entity: "album",
      label: "Bomb (cover)",
      href: "/admin/releases",
      use: (id) =>
        db()
          .insert(schema.albums)
          .values({
            slug: "bomb",
            title: "Bomb",
            albumType: "ep",
            coverId: id,
          }),
    },
    {
      entity: "photo",
      label: "Photo: Fansign",
      href: "/admin/media",
      use: (id) =>
        db().insert(schema.photos).values({ mediaId: id, caption: "Fansign" }),
    },
    {
      entity: "post",
      label: "News (cover)",
      href: "/admin/blog",
      use: (id) =>
        db()
          .insert(schema.posts)
          .values({ slug: "news", title: "News", coverId: id }),
    },
    {
      entity: "event",
      label: "Showcase (poster)",
      href: "/admin/schedule",
      use: (id) =>
        db()
          .insert(schema.events)
          .values({
            title: "Showcase",
            eventType: "concert",
            startsAt: new Date("2027-01-01T00:00:00Z"),
            posterId: id,
          }),
    },
    {
      entity: "hero_slide",
      label: "Hero slide: Welcome",
      href: "/admin/media",
      use: (id) =>
        db()
          .insert(schema.heroSlides)
          .values({ imageId: id, headline: "Welcome" }),
    },
    {
      entity: "city_spot",
      label: "Plaza (model)",
      href: "/admin/media",
      use: (id) =>
        db().insert(schema.citySpots).values({
          name: "Plaza",
          posX: 0,
          posY: 0,
          posZ: 0,
          modelId: id,
        }),
    },
  ];

  it.each(cases)("finds a file used by $label", async (c) => {
    const file = await add();
    const other = await add();
    await c.use(file.id);

    const usage = await getMediaUsage(db(), file.id);
    expect(usage).toEqual([
      {
        entity: c.entity,
        id: expect.any(String),
        label: c.label,
        href: c.href,
      },
    ]);
    expect(await getMediaUsage(db(), other.id)).toEqual([]);

    expect((await getMedia(db(), file.id))?.usageCount).toBe(1);
    const listed = (await listMedia(db())).items;
    expect(listed.find((i) => i.id === file.id)?.usageCount).toBe(1);
    expect(listed.find((i) => i.id === other.id)?.usageCount).toBe(0);
  });

  it("lists a file used as both avatar and cover of one member twice", async () => {
    const file = await add();
    await db().insert(schema.members).values({
      slug: "minju",
      stageName: "Minju",
      colorHex: "#fff",
      avatarId: file.id,
      coverId: file.id,
    });
    const usage = await getMediaUsage(db(), file.id);
    expect(usage.map((u) => u.label).sort()).toEqual([
      "Minju (avatar)",
      "Minju (cover)",
    ]);
    expect((await getMedia(db(), file.id))?.usageCount).toBe(2);
  });
});

describe("deleteMedia", () => {
  it("refuses while the file is used, and allows it once the use is gone", async () => {
    const file = await add();
    const [slide] = await db()
      .insert(schema.heroSlides)
      .values({ imageId: file.id, headline: "Welcome" })
      .returning();

    const blocked = await deleteMedia(db(), file.id);
    expect(blocked).toMatchObject({
      status: "in_use",
      usage: [{ entity: "hero_slide", id: slide.id }],
    });
    expect(await getMedia(db(), file.id)).not.toBeNull();

    await db()
      .delete(schema.heroSlides)
      .where(eq(schema.heroSlides.id, slide.id));
    const done = await deleteMedia(db(), file.id);
    expect(done).toMatchObject({ status: "deleted", media: { id: file.id } });
    expect(await getMedia(db(), file.id)).toBeNull();
  });

  it("does not cascade-delete a photo that uses the file", async () => {
    const file = await add();
    await db().insert(schema.photos).values({ mediaId: file.id });

    expect((await deleteMedia(db(), file.id)).status).toBe("in_use");
    expect(await db().select().from(schema.photos)).toHaveLength(1);
  });

  it("reports a missing file", async () => {
    expect(
      await deleteMedia(db(), "00000000-0000-0000-0000-000000000000"),
    ).toEqual({ status: "not_found" });
  });
});

describe("replaceMediaFile", () => {
  it("swaps the file and its dimensions, keeps the id and its references", async () => {
    const file = await add({ width: 800, height: 600 });
    await db()
      .insert(schema.posts)
      .values({ slug: "p", title: "P", coverId: file.id });

    const result = await replaceMediaFile(db(), file.id, {
      path: "media/new-abc.png",
      url: "https://blob.test/media/new-abc.png",
      mimeType: "image/png",
      width: 1200,
      height: 630,
    });

    expect(result?.previous).toEqual({ path: file.path, url: file.url });
    expect(result?.item).toMatchObject({
      id: file.id,
      path: "media/new-abc.png",
      url: "https://blob.test/media/new-abc.png",
      mimeType: "image/png",
      width: 1200,
      height: 630,
      alt: file.alt,
      credit: file.credit,
      usageCount: 1,
    });
  });

  it("returns null for a missing file", async () => {
    expect(
      await replaceMediaFile(db(), "00000000-0000-0000-0000-000000000000", {
        path: "media/x.png",
        url: "https://blob.test/x.png",
        mimeType: "image/png",
        width: 1,
        height: 1,
      }),
    ).toBeNull();
  });
});

describe("updateMedia", () => {
  it("changes only the given fields and can clear the source url", async () => {
    const file = await add({ sourceUrl: "https://example.com/original" });

    const edited = await updateMedia(db(), file.id, {
      license: "press",
      alt: "New alt",
    });
    expect(edited).toMatchObject({
      license: "press",
      alt: "New alt",
      credit: file.credit,
      sourceUrl: "https://example.com/original",
    });

    const cleared = await updateMedia(db(), file.id, { sourceUrl: null });
    expect(cleared?.sourceUrl).toBeNull();
  });

  it("clears the attention flag once alt and license are fixed", async () => {
    const file = await add({ license: "todo" });
    expect(file.needsAttention).toBe(true);
    const fixed = await updateMedia(db(), file.id, { license: "licensed" });
    expect(fixed?.needsAttention).toBe(false);
    expect((await listMedia(db())).needAttention).toBe(0);
  });

  it("returns null for a missing file", async () => {
    expect(
      await updateMedia(db(), "00000000-0000-0000-0000-000000000000", {
        alt: "x",
      }),
    ).toBeNull();
  });
});
