import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createPhoto,
  deletePhoto,
  getPhotoByMedia,
  updatePhoto,
  type PhotosDb,
} from "@/lib/photos/admin-queries";
import { createMigratedDb } from "../db/helpers";
import {
  ALBUM,
  EDITOR,
  MEMBER_A,
  MEMBER_B,
  MISSING,
  NO_ALT,
  READY,
  seedBasics,
  TODO_LICENSE,
  withUserOn,
} from "./helpers";

let pg: PGlite;
const run = <T>(fn: (db: PhotosDb) => Promise<T>) => withUserOn(pg, EDITOR, fn);

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate photos");
  // Some tests edit the files; put them back so tests do not depend on order.
  await pg.exec(`update media set alt = 'Yunah on stage', license = 'own' where id = '${READY}';
    update media set alt = null, license = 'own' where id = '${NO_ALT}';
    update media set alt = 'Moka waving', license = 'todo' where id = '${TODO_LICENSE}'`);
});

/** Create a photo for READY and return it (fails the test when creation is refused). */
async function add(
  over: Parameters<typeof createPhoto>[1] = { mediaId: READY },
) {
  const result = await run((db) => createPhoto(db, over));
  if (result.status !== "ok") throw new Error(`create: ${result.status}`);
  return result.photo;
}

describe("createPhoto / getPhotoByMedia", () => {
  it("a file that is not in Photo has no photo", async () => {
    expect(await run((db) => getPhotoByMedia(db, READY))).toBeNull();
  });

  it("saves every field and finds it again by media id", async () => {
    const photo = await add({
      mediaId: READY,
      memberIds: [MEMBER_B, MEMBER_A],
      albumId: ALBUM,
      kind: "teaser",
      caption: "  Concept teaser  ",
      takenOn: "2026-03-15",
      status: "draft",
    });
    expect(photo).toMatchObject({
      mediaId: READY,
      memberIds: [MEMBER_B, MEMBER_A],
      albumId: ALBUM,
      kind: "teaser",
      caption: "Concept teaser",
      takenOn: "2026-03-15",
      status: "draft",
    });
    expect(await run((db) => getPhotoByMedia(db, READY))).toEqual(photo);
  });

  it("starts as an empty draft when only the file is given, with sort_order 0", async () => {
    const photo = await add({ mediaId: READY });
    expect(photo).toMatchObject({
      memberIds: [],
      albumId: null,
      kind: null,
      caption: "",
      takenOn: null,
      status: "draft",
    });
    const { rows } = await pg.query<{ sort_order: number }>(
      "select sort_order from photos",
    );
    expect(rows[0].sort_order).toBe(0);
  });

  it("drops member ids that no longer exist instead of saving them", async () => {
    const photo = await add({
      mediaId: READY,
      memberIds: [MEMBER_A, MISSING, MEMBER_B],
    });
    expect(photo.memberIds).toEqual([MEMBER_A, MEMBER_B]);
  });

  it("rejects an album that does not exist and saves nothing", async () => {
    const result = await run((db) =>
      createPhoto(db, { mediaId: READY, albumId: MISSING }),
    );
    expect(result.status).toBe("unknown_album");
    expect((await pg.query("select 1 from photos")).rows).toHaveLength(0);
  });

  it("allows only one photo per file", async () => {
    await add();
    const again = await run((db) => createPhoto(db, { mediaId: READY }));
    expect(again.status).toBe("exists");
    expect((await pg.query("select 1 from photos")).rows).toHaveLength(1);
  });

  it("answers media_not_found for a file that does not exist", async () => {
    const result = await run((db) => createPhoto(db, { mediaId: MISSING }));
    expect(result.status).toBe("media_not_found");
  });

  it("publishes a file that has alt text and a license", async () => {
    const photo = await add({ mediaId: READY, status: "published" });
    expect(photo.status).toBe("published");
  });

  it.each([
    ["has no alt text", NO_ALT, ["Alt text is missing"]],
    ["has license TODO", TODO_LICENSE, ["License is still TODO"]],
  ])(
    "refuses to publish a file that %s, but saves it as a draft",
    async (_n, mediaId, blockers) => {
      const blocked = await run((db) =>
        createPhoto(db, { mediaId, status: "published" }),
      );
      expect(blocked).toEqual({ status: "blocked", blockers });
      expect((await pg.query("select 1 from photos")).rows).toHaveLength(0);

      const draft = await run((db) =>
        createPhoto(db, { mediaId, status: "draft" }),
      );
      expect(draft.status).toBe("ok");
    },
  );
});

describe("updatePhoto", () => {
  it("changes only the fields that are sent", async () => {
    const photo = await add({
      mediaId: READY,
      memberIds: [MEMBER_A],
      caption: "Before",
      kind: "stage",
    });
    const result = await run((db) =>
      updatePhoto(db, photo.id, { caption: "After", albumId: ALBUM }),
    );
    expect(result).toMatchObject({
      status: "ok",
      photo: {
        memberIds: [MEMBER_A],
        caption: "After",
        kind: "stage",
        albumId: ALBUM,
      },
    });
  });

  it("clears the album, kind, date and caption when they are set to empty", async () => {
    const photo = await add({
      mediaId: READY,
      albumId: ALBUM,
      kind: "jacket",
      caption: "x",
      takenOn: "2026-01-01",
    });
    const result = await run((db) =>
      updatePhoto(db, photo.id, {
        albumId: null,
        kind: null,
        caption: "",
        takenOn: null,
      }),
    );
    expect(result).toMatchObject({
      status: "ok",
      photo: { albumId: null, kind: null, caption: "", takenOn: null },
    });
  });

  it("drops dangling member ids when saving", async () => {
    const photo = await add({
      mediaId: READY,
      memberIds: [MEMBER_A, MEMBER_B],
    });
    await pg.exec(
      `insert into members (id, slug, stage_name, color_hex) values ('${MISSING}', 'gone', 'Gone', '#000000')`,
    );
    await pg.exec(`delete from members where id = '${MISSING}'`);
    const result = await run((db) =>
      updatePhoto(db, photo.id, { memberIds: [MISSING, MEMBER_B] }),
    );
    expect(result).toMatchObject({
      status: "ok",
      photo: { memberIds: [MEMBER_B] },
    });
  });

  it("rejects an unknown album and keeps the old values", async () => {
    const photo = await add({ mediaId: READY, caption: "Keep" });
    const result = await run((db) =>
      updatePhoto(db, photo.id, { albumId: MISSING, caption: "Lost" }),
    );
    expect(result.status).toBe("unknown_album");
    expect((await run((db) => getPhotoByMedia(db, READY)))?.caption).toBe(
      "Keep",
    );
  });

  it("answers not_found for an unknown photo", async () => {
    expect((await run((db) => updatePhoto(db, MISSING, {}))).status).toBe(
      "not_found",
    );
  });

  it("refuses to publish while alt text is missing, and allows it once alt text is added", async () => {
    const photo = await add({ mediaId: NO_ALT });
    const blocked = await run((db) =>
      updatePhoto(db, photo.id, { status: "published" }),
    );
    expect(blocked).toEqual({
      status: "blocked",
      blockers: ["Alt text is missing"],
    });
    expect((await run((db) => getPhotoByMedia(db, NO_ALT)))?.status).toBe(
      "draft",
    );

    await pg.exec(
      `update media set alt = 'Now described' where id = '${NO_ALT}'`,
    );
    const ok = await run((db) =>
      updatePhoto(db, photo.id, { status: "published" }),
    );
    expect(ok).toMatchObject({ status: "ok", photo: { status: "published" } });
  });

  it("lists every blocker when both alt text and license are missing", async () => {
    await pg.exec(`update media set license = 'todo' where id = '${NO_ALT}'`);
    const photo = await add({ mediaId: NO_ALT });
    const result = await run((db) =>
      updatePhoto(db, photo.id, { status: "published" }),
    );
    expect(result).toEqual({
      status: "blocked",
      blockers: ["Alt text is missing", "License is still TODO"],
    });
  });

  it("does not block edits to a photo that is already published", async () => {
    const photo = await add({ mediaId: READY, status: "published" });
    await pg.exec(`update media set alt = null where id = '${READY}'`);
    const result = await run((db) =>
      updatePhoto(db, photo.id, { caption: "Fixed typo" }),
    );
    expect(result).toMatchObject({
      status: "ok",
      photo: { caption: "Fixed typo" },
    });
  });

  it("can move a published photo back to draft or archived even when the file is blocked", async () => {
    const photo = await add({ mediaId: TODO_LICENSE });
    await pg.exec(
      `update photos set status = 'published' where id = '${photo.id}'`,
    );
    const result = await run((db) =>
      updatePhoto(db, photo.id, { status: "archived" }),
    );
    expect(result).toMatchObject({
      status: "ok",
      photo: { status: "archived" },
    });
  });
});

describe("deletePhoto", () => {
  it("removes the photo but keeps the media file", async () => {
    const photo = await add();
    expect((await run((db) => deletePhoto(db, photo.id))).status).toBe(
      "deleted",
    );
    expect(await run((db) => getPhotoByMedia(db, READY))).toBeNull();
    expect(
      (await pg.query("select 1 from media where id = $1", [READY])).rows,
    ).toHaveLength(1);
  });

  it("answers not_found when there is nothing to remove", async () => {
    expect((await run((db) => deletePhoto(db, MISSING))).status).toBe(
      "not_found",
    );
  });

  it("lets the same file be added to Photo again afterwards", async () => {
    const photo = await add();
    await run((db) => deletePhoto(db, photo.id));
    expect(
      (await run((db) => createPhoto(db, { mediaId: READY }))).status,
    ).toBe("ok");
  });
});
