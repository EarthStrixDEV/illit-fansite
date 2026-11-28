import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { readHeroSlides, readHome, readHomeMembers } from "@/lib/home/queries";
import { EMPTY_HOME } from "@/lib/home/types";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;
let bare: PGlite;

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
const asGuest = <T>(
  db: PGlite,
  fn: (db: ReturnType<typeof guestDb>) => Promise<T>,
) => as(db, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const MEDIA = (c: string) => `00000000-0000-0000-0000-00000000000${c}`;
const SLIDE = (n: number) => `40000000-0000-0000-0000-00000000000${n}`;
const M = (n: number) => `10000000-0000-0000-0000-00000000000${n}`;
const ALBUM = (n: number) => `20000000-0000-0000-0000-00000000000${n}`;
const TRACK = (n: number) => `30000000-0000-0000-0000-00000000000${n}`;

beforeAll(async () => {
  pg = await createMigratedDb();
  bare = await createMigratedDb();
  // Fixtures go in as the owner, which bypasses RLS. The fact trigger would refuse a published member with a
  // source-less fact, so it is off while the rows go in: the read must be right even for such data.
  await pg.exec(`
    -- a, b: licensed. c: unknown license. d: licensed avatar. e: licensed cover.
    insert into media (id, path, url, mime_type, width, height, alt, credit, license) values
      ('${MEDIA("a")}', 'a.jpg', 'https://x.public.blob.vercel-storage.com/a.jpg', 'image/jpeg', 1600, 900, 'Slide A', 'Credit A', 'own'),
      ('${MEDIA("b")}', 'b.jpg', 'https://x.public.blob.vercel-storage.com/b.jpg', 'image/jpeg', 1600, 900, null, 'Credit B', 'licensed'),
      ('${MEDIA("c")}', 'c.jpg', 'https://x.public.blob.vercel-storage.com/c.jpg', 'image/jpeg', 1600, 900, null, 'Credit C', 'todo'),
      ('${MEDIA("d")}', 'd.jpg', 'https://x.public.blob.vercel-storage.com/d.jpg', 'image/jpeg', 600, 800, 'Avatar', 'Credit D', 'own'),
      ('${MEDIA("e")}', 'e.jpg', 'https://x.public.blob.vercel-storage.com/e.jpg', 'image/jpeg', 600, 600, 'Cover', 'Credit E', 'own');

    -- Show window: open-ended (sort 3), inside (sort 1), not yet (sort 0), over (sort 2), draft, unlicensed image.
    insert into hero_slides (id, image_id, headline, subline, cta_label, cta_url, show_from, show_until, sort_order, status) values
      ('${SLIDE(1)}', '${MEDIA("a")}', 'Open ended', 'Sub', 'Go', '/music', null, null, 3, 'published'),
      ('${SLIDE(2)}', '${MEDIA("b")}', 'Inside window', null, 'Visit', 'https://example.com/x', now() - interval '1 day', now() + interval '1 day', 1, 'published'),
      ('${SLIDE(3)}', '${MEDIA("a")}', 'Not yet', null, null, null, now() + interval '1 day', null, 0, 'published'),
      ('${SLIDE(4)}', '${MEDIA("a")}', 'Over', null, null, null, null, now() - interval '1 hour', 2, 'published'),
      ('${SLIDE(5)}', '${MEDIA("a")}', 'Draft', null, null, null, null, null, 0, 'draft'),
      ('${SLIDE(6)}', '${MEDIA("c")}', 'Unlicensed image', null, null, null, null, null, 0, 'published'),
      ('${SLIDE(7)}', '${MEDIA("b")}', 'Bad link', null, 'Click', 'javascript:alert(1)', null, null, 4, 'published');

    -- alpha: an unsourced fact comes first, then a source that is not http(s), then two real ones. beta: unsourced only.
    insert into members (id, slug, stage_name, name_native, birth_date, nationality, color_hex, sort_order, status, avatar_id) values
      ('${M(1)}', 'alpha', 'Alpha', '알파', '2004-01-15', 'Nation A', '#FFB3D1', 2, 'published', '${MEDIA("d")}'),
      ('${M(2)}', 'beta', 'Beta', null, null, null, 'not-a-color', 1, 'published', '${MEDIA("c")}'),
      ('${M(3)}', 'draft-one', 'Draft', null, null, null, '#000000', 0, 'draft', null);
    alter table member_facts disable trigger require_fact_sources;
    insert into member_facts (member_id, label, value, source_url, sort_order) values
      ('${M(1)}', 'Unsourced', 'no link', null, 0),
      ('${M(1)}', 'Odd', 'odd link', 'javascript:alert(1)', 1),
      ('${M(1)}', 'Real', 'first real fact', 'https://example.com/real', 2),
      ('${M(1)}', 'Later', 'second real fact', 'https://example.com/later', 3),
      ('${M(2)}', 'Unsourced', 'beta fact without a link', null, 0),
      ('${M(3)}', 'Draft fact', 'secret', 'https://example.com/draft', 0);
    alter table member_facts enable trigger require_fact_sources;

    insert into albums (id, slug, title, album_type, release_date, cover_id, spotify_url, theme_from, theme_to, status) values
      ('${ALBUM(1)}', 'new-ep', 'New EP', 'mini_album', '2025-06-16', '${MEDIA("e")}', 'https://open.spotify.com/album/0000000000000000000001', '#FF4F9A', '#4D7CFF', 'published'),
      ('${ALBUM(2)}', 'old-ep', 'Old EP', 'mini_album', '2024-03-25', null, null, null, null, 'published'),
      ('${ALBUM(3)}', 'draft-ep', 'Draft EP', 'mini_album', '2026-01-01', null, null, null, null, 'draft'),
      ('${ALBUM(4)}', 'single', 'A Single', 'digital_single', '2024-11-22', null, null, null, null, 'published');
    insert into tracks (id, album_id, track_no, title, duration_sec, is_title_track, spotify_url) values
      ('${TRACK(1)}', '${ALBUM(1)}', 1, 'New Title', 200, true, 'https://open.spotify.com/track/0000000000000000000002'),
      ('${TRACK(2)}', '${ALBUM(1)}', 2, 'New B-side', 185, false, null),
      ('${TRACK(3)}', '${ALBUM(2)}', 1, 'Old B-side', null, false, null),
      ('${TRACK(4)}', '${ALBUM(2)}', 2, 'Old Title', null, true, null),
      ('${TRACK(5)}', '${ALBUM(3)}', 1, 'Unreleased Title', null, true, null);

    insert into events (title, event_type, starts_at, source_url, status, is_cancelled) values
      ('Long over', 'concert', now() - interval '30 days', 'https://example.com/src', 'published', false),
      ('Later show', 'concert', now() + interval '40 days', 'https://example.com/src', 'published', false),
      ('Soon show', 'concert', now() + interval '10 days', 'https://example.com/src', 'published', false),
      ('Cancelled show', 'concert', now() + interval '5 days', 'https://example.com/src', 'published', true),
      ('Draft show', 'concert', now() + interval '2 days', 'https://example.com/src', 'draft', false);

    insert into posts (slug, title, excerpt, body_md, source, status, published_at, read_minutes) values
      ('p1', 'Post one', 'Excerpt one', 'x', 'ai', 'published', now() - interval '1 day', 3),
      ('p2', 'Post two', 'Excerpt two', 'x', 'human', 'published', now() - interval '2 days', 3),
      ('p3', 'Post three', 'Excerpt three', 'x', 'human', 'published', now() - interval '3 days', 3),
      ('p4', 'Post four', 'Excerpt four', 'x', 'human', 'published', now() - interval '4 days', 3),
      ('p-later', 'Scheduled', 'Excerpt', 'x', 'human', 'published', now() + interval '1 day', 3),
      ('p-draft', 'Draft post', 'Excerpt', 'x', 'human', 'draft', null, 3);
  `);
});
afterAll(async () => {
  await pg.close();
  await bare.close();
});

describe("hero slides", () => {
  it("shows only published slides inside their show window, in sort order", async () => {
    const slides = await asGuest(pg, (db) => readHeroSlides(db));
    expect(slides.map((s) => s.headline)).toEqual([
      "Inside window",
      "Open ended",
      "Bad link",
    ]);
  });

  it("hides a slide before its window opens and after it closes", async () => {
    const headlines = (await asGuest(pg, (db) => readHeroSlides(db))).map(
      (s) => s.headline,
    );
    expect(headlines).not.toContain("Not yet");
    expect(headlines).not.toContain("Over");
  });

  it("hides drafts and slides whose image has an unknown license", async () => {
    const headlines = (await asGuest(pg, (db) => readHeroSlides(db))).map(
      (s) => s.headline,
    );
    expect(headlines).not.toContain("Draft");
    expect(headlines).not.toContain("Unlicensed image");
  });

  it("gives the licensed image with its credit and alt text", async () => {
    const slides = await asGuest(pg, (db) => readHeroSlides(db));
    expect(slides.find((s) => s.headline === "Open ended")).toMatchObject({
      image: {
        url: "https://x.public.blob.vercel-storage.com/a.jpg",
        alt: "Slide A",
        credit: "Credit A",
      },
      subline: "Sub",
    });
    // No alt on the media row: the headline stands in.
    expect(slides.find((s) => s.headline === "Inside window")?.image.alt).toBe(
      "Inside window",
    );
  });

  it("keeps a same-site or http(s) button and drops one with an unsafe link", async () => {
    const slides = await asGuest(pg, (db) => readHeroSlides(db));
    const by = (headline: string) =>
      slides.find((s) => s.headline === headline);
    expect(by("Open ended")).toMatchObject({
      ctaLabel: "Go",
      ctaUrl: "/music",
    });
    expect(by("Inside window")).toMatchObject({
      ctaLabel: "Visit",
      ctaUrl: "https://example.com/x",
    });
    expect(by("Bad link")).toMatchObject({ ctaLabel: null, ctaUrl: null });
  });
});

describe("home members", () => {
  it("lists published members in sort order with their licensed avatar or none", async () => {
    const list = await asGuest(pg, (db) => readHomeMembers(db));
    expect(list.map((m) => m.slug)).toEqual(["beta", "alpha"]);
    expect(list[1].avatar).toMatchObject({ credit: "Credit D" });
    // beta's avatar has an unknown license and its color is invalid.
    expect(list[0].avatar).toBeNull();
    expect(list[0].colorHex).toBe("#B8C8FF");
  });

  it("shows one fact that has a source link, never an unsourced or unsafe one", async () => {
    const list = await asGuest(pg, (db) => readHomeMembers(db));
    expect(list.find((m) => m.slug === "alpha")?.fact).toBe(
      "Real: first real fact",
    );
  });

  it("leaves the fact out when the member has no sourced fact", async () => {
    const list = await asGuest(pg, (db) => readHomeMembers(db));
    expect(list.find((m) => m.slug === "beta")?.fact).toBeNull();
  });

  it("passes birth date and nationality through", async () => {
    const list = await asGuest(pg, (db) => readHomeMembers(db));
    expect(list.find((m) => m.slug === "alpha")).toMatchObject({
      birthDate: "2004-01-15",
      nationality: "Nation A",
    });
  });
});

describe("home read", () => {
  it("builds the carousel from live hero slides when there are some", async () => {
    const home = await asGuest(pg, (db) => readHome(db));
    expect(home.carousel?.kind).toBe("hero");
  });

  it("lists title tracks of published releases, newest release first", async () => {
    const home = await asGuest(pg, (db) => readHome(db));
    expect(home.titleTracks.map((t) => t.title)).toEqual([
      "New Title",
      "Old Title",
    ]);
    // The first has its own embeddable Spotify link.
    expect(home.titleTracks[0].embed).toEqual({
      url: "https://open.spotify.com/embed/track/0000000000000000000002",
      kind: "track",
    });
    expect(home.titleTracks.map((t) => t.albumSlug)).not.toContain("draft-ep");
  });

  it("gives the newest release as the latest, with its licensed cover", async () => {
    const home = await asGuest(pg, (db) => readHome(db));
    expect(home.latest).toMatchObject({
      slug: "new-ep",
      cover: { credit: "Credit E" },
    });
  });

  it("picks the next show: not cancelled, not a draft, not over", async () => {
    const home = await asGuest(pg, (db) => readHome(db));
    expect(home.nextEvent?.event.title).toBe("Soon show");
    expect(new Date(home.nextEvent!.show).getTime()).toBeGreaterThan(
      Date.now(),
    );
  });

  it("gives the three newest published posts, not scheduled or draft ones", async () => {
    const home = await asGuest(pg, (db) => readHome(db));
    expect(home.posts.map((p) => p.slug)).toEqual(["p1", "p2", "p3"]);
    // Only a post written by the AI is flagged.
    expect(home.posts.map((p) => p.isAi)).toEqual([true, false, false]);
  });

  it("falls back to 'Every era' from the releases when no hero slide is live", async () => {
    await pg.exec(`update hero_slides set status = 'draft'`);
    const home = await asGuest(pg, (db) => readHome(db));
    expect(home.carousel?.kind).toBe("eras");
    if (home.carousel?.kind !== "eras") return;
    expect(home.carousel.eras.map((e) => e.title)).toEqual([
      "New EP",
      "A Single",
      "Old EP",
    ]);
    expect(home.carousel.eras[0]).toMatchObject({
      kindLabel: "Mini album",
      releaseDate: "2025-06-16",
      leadTrack: "New Title",
      cover: { credit: "Credit E" },
    });
    // No title track marked on the single: no lead track is claimed.
    expect(home.carousel.eras[1].leadTrack).toBeNull();
  });

  it("returns empty data for an empty database", async () => {
    const home = await asGuest(bare, (db) => readHome(db));
    expect(home).toEqual(EMPTY_HOME);
  });
});
