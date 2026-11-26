import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALBUM_TYPES } from "@/lib/music/types";
import { createMigratedDb } from "./helpers";

let db: PGlite;
beforeAll(async () => {
  db = await createMigratedDb();
});
afterAll(async () => {
  await db.close();
});

const ALBUM = "20000000-0000-0000-0000-0000000000a1";

describe("album types", () => {
  it("the database accepts exactly the types in lib/music/types.ts", async () => {
    for (const [i, type] of ALBUM_TYPES.entries()) {
      await db.exec(
        `insert into albums (slug, title, album_type) values ('t${i}', 'T${i}', '${type}')`,
      );
    }
    for (const bad of ["ep", "single", "album", "", "Mini album"]) {
      await expect(
        db.exec(
          `insert into albums (slug, title, album_type) values ('bad', 'Bad', '${bad}')`,
        ),
        bad,
      ).rejects.toThrow();
    }
  });
});

describe("track numbers", () => {
  beforeAll(async () => {
    await db.exec(`
      insert into albums (id, slug, title, album_type) values ('${ALBUM}', 'ordered', 'Ordered', 'mini_album');
      insert into tracks (album_id, track_no, title) values ('${ALBUM}', 1, 'One'), ('${ALBUM}', 2, 'Two'), ('${ALBUM}', 3, 'Three');
    `);
  });

  it("can be reordered with one UPDATE that swaps numbers", async () => {
    await db.exec(
      `update tracks set track_no = case track_no when 1 then 3 when 3 then 1 else track_no end where album_id = '${ALBUM}'`,
    );
    const { rows } = await db.query<{ title: string }>(
      `select title from tracks where album_id = '${ALBUM}' order by track_no`,
    );
    expect(rows.map((r) => r.title)).toEqual(["Three", "Two", "One"]);
  });

  it("still refuses two tracks with the same number once the change commits", async () => {
    await expect(
      db.exec(
        `update tracks set track_no = 1 where album_id = '${ALBUM}' and title = 'Two'`,
      ),
    ).rejects.toThrow(/duplicate key|unique/i);
  });

  it("keeps the album flag for a checked tracklist, off by default", async () => {
    const { rows } = await db.query<{ tracklist_complete: boolean }>(
      `select tracklist_complete from albums where id = '${ALBUM}'`,
    );
    expect(rows[0].tracklist_complete).toBe(false);
  });
});
