import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { ALBUM_TYPES } from "@/lib/music/types";
import { parseSpotifyUrl, parseYouTubeUrl } from "@/lib/music/embed";
import {
  discographySchema,
  importDiscography,
  importDiscographyRows,
} from "@/scripts/content/discography";
import { seed } from "@/scripts/seed-core";
import { createMigratedDb } from "../db/helpers";

let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
const SEEDED = [
  "super-real-me",
  "ill-like-you",
  "bomb",
  "not-cute-anymore",
  "mamihlapinatapai",
];

const count = async (sql: string) =>
  Number(
    (await pg.query<{ n: string }>(`select count(*) as n from ${sql}`)).rows[0]
      .n,
  );

const content = async () =>
  JSON.parse(
    await readFile(
      path.join(process.cwd(), "data", "content", "discography.json"),
      "utf8",
    ),
  ) as unknown[];

beforeAll(async () => {
  pg = await createMigratedDb();
  db = drizzle(pg, { schema });
  await seed(db);
});
afterAll(async () => {
  await pg.close();
});

describe("data/content/discography.json", () => {
  it("passes the importer schema", async () => {
    const parsed = discographySchema.safeParse(await content());
    expect(parsed.success).toBe(true);
  });

  it("keeps the five seeded slugs and uses only known album types", async () => {
    const all = discographySchema.parse(await content());
    const slugs = all.map((r) => r.slug);
    for (const s of SEEDED) expect(slugs).toContain(s);
    for (const r of all) expect(ALBUM_TYPES).toContain(r.albumType);
  });

  it("has no release dated in the future, and every release is sourced", async () => {
    const all = discographySchema.parse(await content());
    const today = new Date().toISOString().slice(0, 10);
    for (const r of all) {
      expect(r.releaseDate <= today, r.slug).toBe(true);
      expect(r.sources.length, r.slug).toBeGreaterThan(0);
      expect(r.tracks.length, r.slug).toBeGreaterThan(0);
    }
  });

  it("only links embeddable official-player URLs", async () => {
    const all = discographySchema.parse(await content());
    for (const r of all) {
      if (r.spotifyUrl)
        expect(parseSpotifyUrl(r.spotifyUrl)?.kind).toBe("album");
      for (const t of r.tracks) {
        if (t.spotifyUrl)
          expect(parseSpotifyUrl(t.spotifyUrl)?.kind).toBe("track");
        if (t.youtubeUrl) expect(parseYouTubeUrl(t.youtubeUrl)).not.toBeNull();
      }
    }
  });
});

describe("importDiscography", () => {
  it("creates the new releases as drafts and replaces the seeded one-track rows", async () => {
    const all = discographySchema.parse(await content());
    expect(await count("albums")).toBe(5);
    expect(await count("tracks")).toBe(5);

    const seededBefore = await pg.query<{ slug: string; theme_from: string }>(
      "select slug, theme_from from albums order by slug",
    );

    const first = await importDiscography(db);
    const trackTotal = all.reduce((n, r) => n + r.tracks.length, 0);
    expect(first.created).toBe(all.length - SEEDED.length + trackTotal - 5);
    expect(await count("albums")).toBe(all.length);
    expect(await count("tracks")).toBe(trackTotal);
    expect(await count("albums where status <> 'draft'")).toBe(0);

    // The seeded era colors survive; new albums get the neutral pair.
    const after = await pg.query<{ slug: string; theme_from: string }>(
      "select slug, theme_from from albums where slug = any($1)",
      [SEEDED],
    );
    for (const row of after.rows)
      expect(row.theme_from).toBe(
        seededBefore.rows.find((s) => s.slug === row.slug)!.theme_from,
      );
    expect(
      await count(
        "albums where slug = 'break-even' and theme_from = '#FFB3D1' and theme_to = '#B8C8FF'",
      ),
    ).toBe(1);

    // super-real-me had one seeded row ("Magnetic" at track 1); now it holds the four real tracks.
    const srm = await pg.query<{
      track_no: number;
      title: string;
      is_title_track: boolean;
    }>(
      "select t.track_no, t.title, t.is_title_track from tracks t join albums a on a.id = t.album_id where a.slug = 'super-real-me' order by t.track_no",
    );
    expect(srm.rows.map((r) => r.title)).toEqual([
      "My World",
      "Magnetic",
      "Midnight Fiction",
      "Lucky Girl Syndrome",
    ]);
    expect(
      srm.rows.filter((r) => r.is_title_track).map((r) => r.title),
    ).toEqual(["Magnetic"]);

    // The Wikipedia and BELIFT LAB counts of tracks per mini album.
    const trackCount = async (slug: string) =>
      count(
        `tracks t join albums a on a.id = t.album_id where a.slug = '${slug}'`,
      );
    expect(await trackCount("ill-like-you")).toBe(5);
    expect(await trackCount("bomb")).toBe(5);
    expect(await trackCount("not-cute-anymore")).toBe(2);
    expect(await trackCount("mamihlapinatapai")).toBe(5);
    expect(await trackCount("break-even")).toBe(4);
  });

  it("flags only the tracklists it has in full", async () => {
    expect(
      await count("albums where slug = 'super-real-me' and tracklist_complete"),
    ).toBe(1);
    expect(
      await count(
        "albums where slug = 'see-u-tonight' and not tracklist_complete",
      ),
    ).toBe(1);
  });

  it("rerunning changes nothing and adds no duplicates", async () => {
    const albumsBefore = await count("albums");
    const tracksBefore = await count("tracks");
    expect(await importDiscography(db)).toEqual({ created: 0, updated: 0 });
    expect(await count("albums")).toBe(albumsBefore);
    expect(await count("tracks")).toBe(tracksBefore);
    expect(
      await count(
        "(select album_id, track_no from tracks group by 1, 2 having count(*) > 1) d",
      ),
    ).toBe(0);
  });

  it("does not touch the status, era colors or cover an editor set", async () => {
    await pg.query(
      "update albums set status = 'published', theme_from = '#112233', theme_to = '#445566' where slug = 'bomb'",
    );
    await pg.query(
      "update albums set title = 'old title', tracklist_complete = false where slug = 'bomb'",
    );
    const result = await importDiscography(db);
    expect(result.updated).toBe(1);

    const row = await pg.query<{
      status: string;
      theme_from: string;
      theme_to: string;
      title: string;
      tracklist_complete: boolean;
    }>(
      "select status, theme_from, theme_to, title, tracklist_complete from albums where slug = 'bomb'",
    );
    expect(row.rows[0]).toEqual({
      status: "published",
      theme_from: "#112233",
      theme_to: "#445566",
      title: "bomb",
      tracklist_complete: true,
    });
  });

  it("links track members only when a credit is given, and rejects an unknown member", async () => {
    const base = {
      slug: "member-credit-test",
      title: "Member credit test",
      albumType: "digital_single" as const,
      releaseDate: "2025-01-01",
      description: "",
      spotifyUrl: null,
      sources: ["https://example.com/source"],
      tracklistComplete: false,
    };
    const track = {
      trackNo: 1,
      title: "One",
      durationSec: null,
      isTitleTrack: true,
      spotifyUrl: null,
      youtubeUrl: null,
    };
    await importDiscographyRows(db, [
      { ...base, tracks: [{ ...track, memberSlugs: ["yunah", "minju"] }] },
    ]);
    expect(
      await count(
        "track_members tm join tracks t on t.id = tm.track_id where t.title = 'One'",
      ),
    ).toBe(2);

    // No memberSlugs key: existing credits stay (the real data may already hold credits, so compare with before).
    const creditsBefore = await count("track_members");
    await importDiscographyRows(db, [{ ...base, tracks: [track] }]);
    expect(await count("track_members")).toBe(creditsBefore);

    await expect(
      importDiscographyRows(db, [
        { ...base, tracks: [{ ...track, memberSlugs: ["nobody"] }] },
      ]),
    ).rejects.toThrow(/Unknown member/);
  });
});

describe("validation", () => {
  const row = {
    slug: "x",
    title: "X",
    albumType: "mini_album",
    releaseDate: "2025-01-01",
    description: "",
    spotifyUrl: null,
    sources: ["https://example.com/a"],
    tracklistComplete: false,
    tracks: [],
  };

  it("rejects a release with no source, before touching the database", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "illit-disco-"));
    try {
      await writeFile(
        path.join(dir, "discography.json"),
        JSON.stringify([{ ...row, sources: [] }]),
      );
      const albumsBefore = await count("albums");
      await expect(importDiscography(db, dir)).rejects.toThrow(/source/i);
      expect(await count("albums")).toBe(albumsBefore);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("rejects bad album types, links, duplicate track numbers and a complete empty tracklist", () => {
    const bad = (patch: object) =>
      discographySchema.safeParse([{ ...row, ...patch }]);
    expect(bad({ albumType: "ep" }).success).toBe(false);
    expect(bad({ releaseDate: "2025-13-40" }).success).toBe(false);
    expect(bad({ spotifyUrl: "https://example.com/album/1" }).success).toBe(
      false,
    );
    expect(bad({ sources: ["not a url"] }).success).toBe(false);
    expect(bad({ tracklistComplete: true }).success).toBe(false);
    const t = (n: number, title = true) => ({
      trackNo: n,
      title: `T${n}`,
      durationSec: null,
      isTitleTrack: title,
      spotifyUrl: null,
      youtubeUrl: null,
    });
    expect(bad({ tracks: [t(1, false), t(1, false)] }).success).toBe(false);
    expect(bad({ tracks: [t(1), t(2)] }).success).toBe(false);
    expect(bad({ tracks: [t(1), t(2, false)] }).success).toBe(true);
    expect(
      bad({
        tracks: [{ ...t(1), youtubeUrl: "https://example.com/watch?v=abc" }],
      }).success,
    ).toBe(false);
  });

  it("imports nothing when the file is missing", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "illit-disco-"));
    try {
      expect(await importDiscography(db, dir)).toEqual({
        created: 0,
        updated: 0,
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
