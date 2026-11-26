import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { photoTags, TAG } from "@/lib/cache";
import {
  DEFAULT_PHOTO_LAYOUT,
  PHOTO_KINDS,
  PHOTO_LAYOUTS,
  photoLayoutFromSetting,
} from "@/lib/photos/types";
import { createMigratedDb } from "./helpers";

let db: PGlite;
const MEDIA = "00000000-0000-0000-0000-0000000000f1";

beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(
    `insert into media (id, path, url, mime_type, credit, license) values ('${MEDIA}', 'p.jpg', 'https://blob/p.jpg', 'image/jpeg', 'Credit', 'own')`,
  );
});
afterAll(async () => {
  await db.close();
});

describe("photo kinds", () => {
  it("the database accepts exactly the kinds in lib/photos/types.ts, or none", async () => {
    for (const kind of PHOTO_KINDS)
      await db.exec(
        `insert into photos (media_id, kind) values ('${MEDIA}', '${kind}')`,
      );
    await db.exec(`insert into photos (media_id) values ('${MEDIA}')`);
    for (const bad of ["Teaser", "poster", ""]) {
      await expect(
        db.exec(
          `insert into photos (media_id, kind) values ('${MEDIA}', '${bad}')`,
        ),
        bad,
      ).rejects.toThrow();
    }
  });
});

describe("photo filters", () => {
  const A = "10000000-0000-0000-0000-0000000000a1";
  const B = "10000000-0000-0000-0000-0000000000b2";

  it("finds photos by member through the member_ids array", async () => {
    await db.exec(`
      insert into photos (media_id, member_ids, caption) values
        ('${MEDIA}', array['${A}']::uuid[], 'only A'),
        ('${MEDIA}', array['${A}', '${B}']::uuid[], 'A and B'),
        ('${MEDIA}', array['${B}']::uuid[], 'only B');
    `);
    const { rows } = await db.query<{ caption: string }>(
      `select caption from photos where member_ids @> array['${A}']::uuid[] order by caption`,
    );
    expect(rows.map((r) => r.caption)).toEqual(["A and B", "only A"]);
  });
});

describe("photo layouts", () => {
  it("falls back to the default for anything that is not a layout", () => {
    expect(PHOTO_LAYOUTS).toHaveLength(5);
    for (const layout of PHOTO_LAYOUTS)
      expect(photoLayoutFromSetting(layout)).toBe(layout);
    for (const bad of [null, undefined, "", "Masonry", "wall", 3, {}, ["grid"]])
      expect(photoLayoutFromSetting(bad)).toBe(DEFAULT_PHOTO_LAYOUT);
  });

  it("a photo save touches the photo tag", () => {
    expect(photoTags()).toEqual([TAG.photos]);
  });
});
