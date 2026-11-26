import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import {
  readMemberList,
  readMemberProfile,
  readMemberSlugs,
} from "@/lib/members/public-queries";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
const asGuest = <T>(fn: (db: ReturnType<typeof guestDb>) => Promise<T>) =>
  as(pg, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const M = (n: number) => `10000000-0000-0000-0000-00000000000${n}`;
const MEDIA = (c: string) => `00000000-0000-0000-0000-00000000000${c}`;
const ALBUM = (n: number) => `20000000-0000-0000-0000-00000000000${n}`;
const TRACK = (n: number) => `30000000-0000-0000-0000-00000000000${n}`;

// Fixtures go in as the owner, which bypasses RLS and triggers' role checks.
beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(`
    -- a: licensed avatar of alpha. b, e: licensed photos. c: unknown license. d: used only by a draft photo.
    insert into media (id, path, url, mime_type, width, height, alt, credit, license) values
      ('${MEDIA("a")}', 'a.jpg', 'https://x.public.blob.vercel-storage.com/a.jpg', 'image/jpeg', 600, 800, 'Alpha portrait', 'Credit A', 'own'),
      ('${MEDIA("b")}', 'b.jpg', 'https://x.public.blob.vercel-storage.com/b.jpg', 'image/jpeg', 800, 600, null, 'Credit B', 'licensed'),
      ('${MEDIA("c")}', 'c.jpg', 'https://x.public.blob.vercel-storage.com/c.jpg', 'image/jpeg', null, null, null, 'Credit C', 'todo'),
      ('${MEDIA("d")}', 'd.jpg', 'https://x.public.blob.vercel-storage.com/d.jpg', 'image/jpeg', null, null, null, 'Credit D', 'own'),
      ('${MEDIA("e")}', 'e.jpg', 'https://x.public.blob.vercel-storage.com/e.jpg', 'image/jpeg', null, null, 'Shared shot', 'Credit E', 'press');

    -- beta sorts first (sort_order 1) even though alpha was inserted first. beta's avatar has an unknown license.
    insert into members (id, slug, stage_name, name_native, birth_date, color_hex, position, sort_order, status, avatar_id) values
      ('${M(1)}', 'alpha', 'Alpha', '알파', '2004-01-15', '#FFB3D1', '{Vocal,Dancer}', 2, 'published', '${MEDIA("a")}'),
      ('${M(2)}', 'beta', 'Beta', null, null, 'not-a-color', null, 1, 'published', '${MEDIA("c")}'),
      ('${M(3)}', 'draft-one', 'Draft', null, null, '#000000', null, 0, 'draft', null);

    insert into member_facts (member_id, label, value, source_url, sort_order) values
      ('${M(1)}', 'Second', 'alpha second fact', 'https://example.com/second', 2),
      ('${M(1)}', 'First', 'alpha first fact', 'https://example.com/first', 1),
      ('${M(1)}', 'Bad link', 'alpha odd source', 'javascript:alert(1)', 3),
      ('${M(2)}', 'Only', 'beta fact', 'https://example.com/beta', 1),
      ('${M(3)}', 'Draft fact', 'secret', null, 1);

    insert into albums (id, slug, title, album_type, release_date, status) values
      ('${ALBUM(1)}', 'new-ep', 'New EP', 'mini_album', '2025-06-16', 'published'),
      ('${ALBUM(2)}', 'old-ep', 'Old EP', 'mini_album', '2024-03-25', 'published'),
      ('${ALBUM(3)}', 'draft-ep', 'Draft EP', 'mini_album', '2026-01-01', 'draft');
    insert into tracks (id, album_id, track_no, title, is_title_track, spotify_url) values
      ('${TRACK(1)}', '${ALBUM(1)}', 1, 'New Title', true, 'https://open.spotify.com/track/x'),
      ('${TRACK(2)}', '${ALBUM(1)}', 2, 'New B-side', false, null),
      ('${TRACK(3)}', '${ALBUM(2)}', 1, 'Old Title', false, null),
      ('${TRACK(4)}', '${ALBUM(3)}', 1, 'Unreleased', false, null);
    insert into track_members (track_id, member_id) values
      ('${TRACK(1)}', '${M(1)}'), ('${TRACK(2)}', '${M(2)}'),
      ('${TRACK(3)}', '${M(1)}'), ('${TRACK(4)}', '${M(1)}');

    -- Gallery for alpha: p2 (sort 0, shared with beta) before p1 (sort 1). p3 is a draft, p5 has an unlicensed file,
    -- p4 is beta only.
    insert into photos (id, media_id, member_ids, caption, sort_order, status) values
      ('50000000-0000-0000-0000-000000000001', '${MEDIA("b")}', '{${M(1)}}', 'Alpha alone', 1, 'published'),
      ('50000000-0000-0000-0000-000000000002', '${MEDIA("e")}', '{${M(1)},${M(2)}}', null, 0, 'published'),
      ('50000000-0000-0000-0000-000000000003', '${MEDIA("d")}', '{${M(1)}}', 'draft photo', 2, 'draft'),
      ('50000000-0000-0000-0000-000000000004', '${MEDIA("b")}', '{${M(2)}}', 'beta only', 3, 'published'),
      ('50000000-0000-0000-0000-000000000005', '${MEDIA("c")}', '{${M(1)}}', 'unlicensed file', 4, 'published');

    insert into posts (id, slug, title, excerpt, member_id, status, published_at, read_minutes) values
      ('60000000-0000-0000-0000-000000000001', 'older', 'Older', 'about alpha', '${M(1)}', 'published', now() - interval '10 days', 3),
      ('60000000-0000-0000-0000-000000000002', 'newer', 'Newer', null, '${M(1)}', 'published', now() - interval '1 day', null),
      ('60000000-0000-0000-0000-000000000003', 'scheduled', 'Scheduled', null, '${M(1)}', 'published', now() + interval '2 days', null),
      ('60000000-0000-0000-0000-000000000004', 'draft-post', 'Draft post', null, '${M(1)}', 'draft', null, null),
      ('60000000-0000-0000-0000-000000000005', 'beta-post', 'Beta post', null, '${M(2)}', 'published', now() - interval '1 day', null),
      ('60000000-0000-0000-0000-000000000006', 'no-member', 'About nobody', null, null, 'published', now() - interval '1 day', null);
  `);
});
afterAll(async () => {
  await pg.close();
});

describe("member list", () => {
  it("returns only published members, ordered by sort_order", async () => {
    const list = await asGuest((db) => readMemberList(db));
    expect(list.map((m) => m.slug)).toEqual(["beta", "alpha"]);
  });

  it("gives a card its licensed photo with credit, its positions and its first fact", async () => {
    const list = await asGuest((db) => readMemberList(db));
    const alpha = list.find((m) => m.slug === "alpha")!;
    expect(alpha.avatar).toEqual({
      url: "https://x.public.blob.vercel-storage.com/a.jpg",
      alt: "Alpha portrait",
      credit: "Credit A",
      width: 600,
      height: 800,
    });
    expect(alpha.positions).toEqual(["Vocal", "Dancer"]);
    expect(alpha.fact).toBe("alpha first fact");
    expect(alpha.birthDate).toBe("2004-01-15");
  });

  it("shows no photo when the file is unlicensed, and falls back from an invalid color", async () => {
    const list = await asGuest((db) => readMemberList(db));
    const beta = list.find((m) => m.slug === "beta")!;
    expect(beta.avatar).toBeNull();
    expect(beta.colorHex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(beta.positions).toEqual([]);
  });

  it("lists published slugs for static generation", async () => {
    expect(await asGuest((db) => readMemberSlugs(db))).toEqual([
      "beta",
      "alpha",
    ]);
  });
});

describe("member detail", () => {
  it("returns facts in order, each with its source link", async () => {
    const alpha = (await asGuest((db) => readMemberProfile(db, "alpha")))!;
    expect(alpha.facts.map((f) => [f.value, f.sourceUrl])).toEqual([
      ["alpha first fact", "https://example.com/first"],
      ["alpha second fact", "https://example.com/second"],
      ["alpha odd source", null], // a non-http source is dropped, never rendered as a link
    ]);
  });

  it("returns only tracks of published albums, newest release first", async () => {
    const alpha = (await asGuest((db) => readMemberProfile(db, "alpha")))!;
    expect(alpha.tracks.map((t) => [t.title, t.albumTitle])).toEqual([
      ["New Title", "New EP"],
      ["Old Title", "Old EP"],
    ]);
    expect(alpha.tracks[0]).toMatchObject({
      isTitleTrack: true,
      albumReleaseDate: "2025-06-16",
      spotifyUrl: "https://open.spotify.com/track/x",
    });
  });

  it("returns only published, licensed photos that include the member, in sort order", async () => {
    const alpha = (await asGuest((db) => readMemberProfile(db, "alpha")))!;
    expect(alpha.photos.map((p) => p.image.credit)).toEqual([
      "Credit E",
      "Credit B",
    ]);
    expect(alpha.photos[1]).toMatchObject({
      caption: "Alpha alone",
      image: { alt: "Photo of Alpha", width: 800, height: 600 },
    });
    const beta = (await asGuest((db) => readMemberProfile(db, "beta")))!;
    expect(beta.photos.map((p) => p.caption)).toEqual([null, "beta only"]);
  });

  it("returns only live posts about the member, newest first", async () => {
    const alpha = (await asGuest((db) => readMemberProfile(db, "alpha")))!;
    expect(alpha.posts.map((p) => p.slug)).toEqual(["newer", "older"]);
    expect(alpha.posts[1]).toMatchObject({
      excerpt: "about alpha",
      readMinutes: 3,
    });
    expect(typeof alpha.posts[0].publishedAt).toBe("string");
  });

  it("returns nothing for a draft or unknown slug", async () => {
    expect(
      await asGuest((db) => readMemberProfile(db, "draft-one")),
    ).toBeNull();
    expect(await asGuest((db) => readMemberProfile(db, "nobody"))).toBeNull();
  });

  it("returns a result that survives the JSON cache unchanged", async () => {
    const alpha = (await asGuest((db) => readMemberProfile(db, "alpha")))!;
    expect(JSON.parse(JSON.stringify(alpha))).toEqual(alpha);
  });

  it("gives a member with no tracks, posts or photos empty lists", async () => {
    // beta has one photo pair and a track, so publish a bare member to check the empty case.
    await pg.exec(
      `insert into members (slug, stage_name, color_hex, status) values ('bare', 'Bare', '#A8EBD9', 'published')`,
    );
    const bare = (await asGuest((db) => readMemberProfile(db, "bare")))!;
    expect(bare).toMatchObject({
      facts: [],
      tracks: [],
      posts: [],
      photos: [],
    });
  });
});
