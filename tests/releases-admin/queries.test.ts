import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createRelease,
  deleteRelease,
  getRelease,
  listReleases,
  updateRelease,
} from "@/lib/music/admin-queries";
import { createAlbumSchema, patchAlbumSchema } from "@/lib/music/admin-schema";
import { createMigratedDb } from "../db/helpers";
import { COVER, EDITOR, MINJU, seedBasics, withUserOn, YUNAH } from "./helpers";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate albums cascade");
});

const run = <T>(fn: Parameters<typeof withUserOn<T>>[2]) =>
  withUserOn(pg, EDITOR, fn);

const album = (over: Record<string, unknown> = {}) =>
  createAlbumSchema.parse({
    slug: "bomb",
    title: "bomb",
    albumType: "mini_album",
    ...over,
  });

const patch = (body: Record<string, unknown>) => patchAlbumSchema.parse(body);

const track = (title: string, over: Record<string, unknown> = {}) => ({
  title,
  ...over,
});

const mk = (body: Record<string, unknown> = {}) =>
  run((db) => createRelease(db, album(body)));

describe("createRelease", () => {
  it("saves the release and numbers the tracks 1..n with their members, in one go", async () => {
    const created = await mk({
      releaseDate: "2025-06-16",
      coverId: COVER,
      themeFrom: "#FFE66D",
      themeTo: "#FF8CC0",
      spotifyUrl: "https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy",
      tracks: [
        track("Do the Dance", {
          duration: "2:45",
          isTitleTrack: true,
          memberIds: [YUNAH, MINJU],
        }),
        track("Jellyfish", { duration: "" }),
      ],
    });
    expect(created).toMatchObject({
      slug: "bomb",
      status: "draft",
      albumType: "mini_album",
      releaseDate: "2025-06-16",
      coverUrl: "https://blob.test/media/cover.webp",
      themeFrom: "#FFE66D",
      tracklistComplete: false,
      trackCount: 2,
    });
    expect(
      created.tracks.map((t) => [t.trackNo, t.title, t.durationSec]),
    ).toEqual([
      [1, "Do the Dance", 165],
      [2, "Jellyfish", null],
    ]);
    expect(created.tracks[0]).toMatchObject({ isTitleTrack: true });
    expect([...created.tracks[0].memberIds].sort()).toEqual([YUNAH, MINJU]);
    expect(created.tracks[1].memberIds).toEqual([]);
  });

  it("accepts a release with no date and no tracks (a promo single)", async () => {
    const created = await mk({ slug: "moonride", albumType: "promo_single" });
    expect(created).toMatchObject({
      releaseDate: null,
      trackCount: 0,
      tracks: [],
    });
  });

  it("throws on a duplicate slug and keeps only the first release", async () => {
    await mk({ tracks: [track("A")] });
    await expect(mk({ tracks: [track("B")] })).rejects.toMatchObject({
      cause: { code: "23505" },
    });
    expect(await run((db) => listReleases(db))).toHaveLength(1);
  });
});

describe("listReleases", () => {
  it("lists newest first, undated last, with track counts and cover url", async () => {
    await mk({ slug: "old", title: "Old", releaseDate: "2024-03-25" });
    await mk({
      slug: "new",
      title: "New",
      releaseDate: "2025-06-16",
      coverId: COVER,
      tracks: [track("A"), track("B")],
    });
    await mk({ slug: "promo", title: "Promo", albumType: "promo_single" });

    const list = await run((db) => listReleases(db));
    expect(list.map((r) => [r.slug, r.trackCount])).toEqual([
      ["new", 2],
      ["old", 0],
      ["promo", 0],
    ]);
    expect(list[0].coverUrl).toBe("https://blob.test/media/cover.webp");
    expect(list[1].coverUrl).toBeNull();
  });
});

describe("updateRelease", () => {
  it("edits fields, adds, removes and reorders tracks and replaces members in one transaction", async () => {
    const created = await mk({
      tracks: [
        track("One", { memberIds: [YUNAH] }),
        track("Two", { memberIds: [MINJU] }),
        track("Three"),
      ],
    });
    const [one, two, three] = created.tracks;

    const result = await run((db) =>
      updateRelease(
        db,
        created.id,
        patch({
          title: "bomb (deluxe)",
          status: "published",
          tracklistComplete: true,
          tracks: [
            // reordered: Three first, Two second, One dropped, a new track last
            { id: three.id, title: "Three", duration: "3:05" },
            { id: two.id, title: "Two (edited)", memberIds: [YUNAH, MINJU] },
            { title: "Four", isTitleTrack: true },
          ],
        }),
      ),
    );
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    const { release } = result;
    expect(release).toMatchObject({
      title: "bomb (deluxe)",
      status: "published",
      tracklistComplete: true,
      trackCount: 3,
    });
    expect(
      release.tracks.map((t) => [t.trackNo, t.title, t.durationSec]),
    ).toEqual([
      [1, "Three", 185],
      [2, "Two (edited)", null],
      [3, "Four", null],
    ]);
    // Kept tracks keep their ids; the dropped one is gone, the new one has a fresh id.
    expect(release.tracks[0].id).toBe(three.id);
    expect(release.tracks[1].id).toBe(two.id);
    expect(release.tracks.map((t) => t.id)).not.toContain(one.id);
    expect(release.tracks[2].isTitleTrack).toBe(true);
    expect([...release.tracks[1].memberIds].sort()).toEqual([YUNAH, MINJU]);
    // The removed track's member link went with it.
    expect(
      (
        await pg.query("select 1 from track_members where track_id = $1", [
          one.id,
        ])
      ).rows,
    ).toHaveLength(0);
  });

  it("swaps two track numbers in one statement without a clash", async () => {
    const created = await mk({
      tracks: [track("A"), track("B"), track("C")],
    });
    const [a, b, c] = created.tracks;
    const result = await run((db) =>
      updateRelease(
        db,
        created.id,
        patch({
          tracks: [
            { id: b.id, title: "B" },
            { id: a.id, title: "A" },
            { id: c.id, title: "C" },
          ],
        }),
      ),
    );
    expect(result.status).toBe("ok");
    const after = await run((db) => getRelease(db, created.id));
    expect(after!.tracks.map((t) => [t.trackNo, t.title])).toEqual([
      [1, "B"],
      [2, "A"],
      [3, "C"],
    ]);
  });

  it("leaves the tracklist alone when the patch has no tracks", async () => {
    const created = await mk({ tracks: [track("A", { memberIds: [YUNAH] })] });
    const result = await run((db) =>
      updateRelease(db, created.id, patch({ description: "Hello" })),
    );
    expect(result.status).toBe("ok");
    const after = await run((db) => getRelease(db, created.id));
    expect(after).toMatchObject({ description: "Hello", trackCount: 1 });
    expect(after!.tracks[0].memberIds).toEqual([YUNAH]);
  });

  it("an empty tracks list removes every track", async () => {
    const created = await mk({ tracks: [track("A"), track("B")] });
    await run((db) => updateRelease(db, created.id, patch({ tracks: [] })));
    expect((await run((db) => getRelease(db, created.id)))!.trackCount).toBe(0);
  });

  it("reports the previous slug and refuses a taken slug without changing anything", async () => {
    await mk({ slug: "taken" });
    const created = await mk({ slug: "mine", tracks: [track("A")] });
    const renamed = await run((db) =>
      updateRelease(db, created.id, patch({ slug: "mine-2" })),
    );
    expect(renamed).toMatchObject({ status: "ok", previousSlug: "mine" });

    await expect(
      run((db) =>
        updateRelease(
          db,
          created.id,
          patch({ slug: "taken", tracks: [{ title: "Changed" }] }),
        ),
      ),
    ).rejects.toMatchObject({ cause: { code: "23505" } });
    const after = await run((db) => getRelease(db, created.id));
    expect(after!.slug).toBe("mine-2");
    expect(after!.tracks.map((t) => t.title)).toEqual(["A"]);
  });

  it("refuses a track id from another release and writes nothing", async () => {
    const a = await mk({ slug: "a", title: "A", tracks: [track("Keep")] });
    const b = await mk({ slug: "b", title: "B", tracks: [track("Other")] });
    const result = await run((db) =>
      updateRelease(
        db,
        a.id,
        patch({
          title: "Hacked",
          tracks: [{ id: b.tracks[0].id, title: "Stolen" }],
        }),
      ),
    );
    expect(result).toEqual({ status: "stale_tracks" });
    expect((await run((db) => getRelease(db, a.id)))!.title).toBe("A");
    expect((await run((db) => getRelease(db, b.id)))!.tracks[0].title).toBe(
      "Other",
    );
  });

  it("answers not_found for a missing release", async () => {
    const result = await run((db) =>
      updateRelease(
        db,
        "00000000-0000-4000-8000-000000000000",
        patch({ title: "x" }),
      ),
    );
    expect(result).toEqual({ status: "not_found" });
  });

  it("rolls back every write when the transaction fails", async () => {
    const created = await mk({ tracks: [track("A"), track("B")] });
    await expect(
      run(async (db) => {
        await updateRelease(
          db,
          created.id,
          patch({ title: "Half done", tracks: [{ title: "Only" }] }),
        );
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    const after = await run((db) => getRelease(db, created.id));
    expect(after!.title).toBe("bomb");
    expect(after!.tracks.map((t) => t.title)).toEqual(["A", "B"]);
  });
});

describe("deleteRelease", () => {
  it("deletes a draft with its tracks and member links", async () => {
    const created = await mk({
      tracks: [track("A", { memberIds: [YUNAH] })],
    });
    const result = await run((db) => deleteRelease(db, created.id));
    expect(result).toEqual({ status: "deleted", slug: "bomb" });
    expect((await pg.query("select 1 from tracks")).rows).toHaveLength(0);
    expect((await pg.query("select 1 from track_members")).rows).toHaveLength(
      0,
    );
  });

  it("refuses a published release until it is archived", async () => {
    const created = await mk({ status: "published" });
    expect(await run((db) => deleteRelease(db, created.id))).toEqual({
      status: "published",
    });
    await run((db) =>
      updateRelease(db, created.id, patch({ status: "archived" })),
    );
    expect((await run((db) => deleteRelease(db, created.id))).status).toBe(
      "deleted",
    );
  });

  it("answers not_found for a missing release", async () => {
    expect(
      await run((db) =>
        deleteRelease(db, "00000000-0000-4000-8000-000000000000"),
      ),
    ).toEqual({ status: "not_found" });
  });
});

describe("who may write", () => {
  it("a fan cannot create a release", async () => {
    await expect(
      withUserOn(pg, "u-fan", (db) => createRelease(db, album())),
    ).rejects.toBeTruthy();
    expect(await run((db) => listReleases(db))).toHaveLength(0);
  });
});
