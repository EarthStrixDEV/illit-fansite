import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { readMusic } from "@/lib/music/public-queries";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
const asGuest = <T>(fn: (db: ReturnType<typeof guestDb>) => Promise<T>) =>
  as(pg, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const MEDIA = (c: string) => `00000000-0000-0000-0000-00000000000${c}`;
const ALBUM = (n: number) =>
  `20000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const TRACK = (n: number) =>
  `30000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;

const SPOTIFY_ALBUM = "https://open.spotify.com/album/0000000000000000000001";

beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(`
    -- a: licensed cover of "new-ep". c: unknown license, so the guest cannot see it.
    insert into media (id, path, url, mime_type, width, height, alt, credit, license) values
      ('${MEDIA("a")}', 'a.jpg', 'https://x.public.blob.vercel-storage.com/a.jpg', 'image/jpeg', 600, 600, 'New EP cover', 'Credit A', 'own'),
      ('${MEDIA("c")}', 'c.jpg', 'https://x.public.blob.vercel-storage.com/c.jpg', 'image/jpeg', null, null, null, 'Credit C', 'todo');

    insert into albums (id, slug, title, album_type, release_date, cover_id, spotify_url, theme_from, theme_to, tracklist_complete, status) values
      ('${ALBUM(1)}', 'new-ep', 'New EP', 'mini_album', '2025-06-16', '${MEDIA("a")}', '${SPOTIFY_ALBUM}', '#FF4F9A', '#4D7CFF', true, 'published'),
      ('${ALBUM(2)}', 'old-ep', 'Old EP', 'mini_album', '2024-03-25', null, null, 'red', null, false, 'published'),
      ('${ALBUM(3)}', 'draft-ep', 'Draft EP', 'mini_album', '2026-01-01', null, null, null, null, false, 'draft'),
      ('${ALBUM(4)}', 'undated', 'Undated Single', 'digital_single', null, null, null, null, null, false, 'published'),
      ('${ALBUM(5)}', 'collab', 'A Collab', 'collab_ost', '2024-11-22', '${MEDIA("c")}', null, null, null, false, 'published');

    -- Inserted out of order on purpose: track 2 before track 1.
    insert into tracks (id, album_id, track_no, title, duration_sec, is_title_track, spotify_url, youtube_url) values
      ('${TRACK(2)}', '${ALBUM(1)}', 2, 'New B-side', 185, false, null, null),
      ('${TRACK(1)}', '${ALBUM(1)}', 1, 'New Title', 200, true, 'https://open.spotify.com/track/0000000000000000000002', 'https://youtu.be/SampleVid01'),
      ('${TRACK(3)}', '${ALBUM(2)}', 1, 'Old Title', null, false, 'javascript:alert(1)', null),
      ('${TRACK(4)}', '${ALBUM(3)}', 1, 'Unreleased', null, false, null, null);
  `);
});
afterAll(async () => {
  await pg.close();
});

describe("public music read", () => {
  it("returns only published albums, newest first, with undated albums last", async () => {
    const list = await asGuest((db) => readMusic(db));
    expect(list.map((a) => a.slug)).toEqual([
      "new-ep",
      "collab",
      "old-ep",
      "undated",
    ]);
  });

  it("hides a draft album's tracks along with the album", async () => {
    const list = await asGuest((db) => readMusic(db));
    expect(list.flatMap((a) => a.tracks.map((t) => t.title))).not.toContain(
      "Unreleased",
    );
  });

  it("gives each album its tracks in track-number order", async () => {
    const list = await asGuest((db) => readMusic(db));
    const ep = list.find((a) => a.slug === "new-ep")!;
    expect(ep.tracks.map((t) => [t.trackNo, t.title])).toEqual([
      [1, "New Title"],
      [2, "New B-side"],
    ]);
    expect(ep.tracks[0]).toMatchObject({
      isTitleTrack: true,
      durationSec: 200,
      spotifyUrl: "https://open.spotify.com/track/0000000000000000000002",
      youtubeUrl: "https://youtu.be/SampleVid01",
    });
    expect(ep.tracks[1].durationSec).toBe(185);
    expect(list.find((a) => a.slug === "undated")!.tracks).toEqual([]);
  });

  it("precomputes group and year, and keeps release dates as plain strings", async () => {
    const list = await asGuest((db) => readMusic(db));
    expect(list.map((a) => [a.slug, a.group, a.year, a.releaseDate])).toEqual([
      ["new-ep", "album", "2025", "2025-06-16"],
      ["collab", "other", "2024", "2024-11-22"],
      ["old-ep", "album", "2024", "2024-03-25"],
      ["undated", "single", null, null],
    ]);
  });

  it("gives a licensed cover with its credit, and no cover when the file is hidden by RLS", async () => {
    const list = await asGuest((db) => readMusic(db));
    expect(list.find((a) => a.slug === "new-ep")!.cover).toEqual({
      url: "https://x.public.blob.vercel-storage.com/a.jpg",
      alt: "New EP cover",
      credit: "Credit A",
      width: 600,
      height: 600,
    });
    expect(list.find((a) => a.slug === "collab")!.cover).toBeNull();
    expect(list.find((a) => a.slug === "old-ep")!.cover).toBeNull();
  });

  it("keeps valid era colors and drops invalid ones", async () => {
    const list = await asGuest((db) => readMusic(db));
    expect(list.find((a) => a.slug === "new-ep")).toMatchObject({
      themeFrom: "#FF4F9A",
      themeTo: "#4D7CFF",
    });
    expect(list.find((a) => a.slug === "old-ep")).toMatchObject({
      themeFrom: null,
      themeTo: null,
    });
  });

  it("never passes a non-http link through", async () => {
    const list = await asGuest((db) => readMusic(db));
    const old = list.find((a) => a.slug === "old-ep")!;
    expect(old.tracks[0].spotifyUrl).toBeNull();
    expect(list.find((a) => a.slug === "new-ep")!.spotifyUrl).toBe(
      SPOTIFY_ALBUM,
    );
  });

  it("returns a result that survives the JSON cache unchanged", async () => {
    const list = await asGuest((db) => readMusic(db));
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
  });

  it("returns an empty list when nothing is published", async () => {
    const empty = await createMigratedDb();
    try {
      const list = await as(empty, null, (tx) =>
        readMusic(drizzle(tx as unknown as PGlite, { schema })),
      );
      expect(list).toEqual([]);
    } finally {
      await empty.close();
    }
  });
});

describe("guest access", () => {
  it("a guest cannot read draft albums or their tracks directly", async () => {
    const rows = await asGuest(async (db) => {
      const a = await db.select().from(schema.albums);
      const t = await db.select().from(schema.tracks);
      return { albums: a.map((x) => x.slug), tracks: t.map((x) => x.title) };
    });
    expect(rows.albums).not.toContain("draft-ep");
    expect(rows.tracks).not.toContain("Unreleased");
  });
});
