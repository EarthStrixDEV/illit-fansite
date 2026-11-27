import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { readAbout } from "@/lib/about/public-queries";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
const asGuest = <T>(fn: (db: ReturnType<typeof guestDb>) => Promise<T>) =>
  as(pg, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const id = (kind: string, n: number) =>
  `${kind}0000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const SOURCE = "https://example.com/notice";

beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(`
    insert into members (id, slug, stage_name, color_hex, status) values
      ('${id("1", 1)}', 'yunah', 'Yunah', '#ffb3d1', 'published'),
      ('${id("1", 2)}', 'minju', 'Minju', '#b8c8ff', 'published'),
      ('${id("1", 3)}', 'hidden', 'Hidden', '#a8ebd9', 'draft');

    insert into albums (id, slug, title, album_type, release_date, status) values
      -- Inserted out of order on purpose.
      ('${id("2", 1)}', 'newer', 'Newer', 'single_album', '2025-11-24', 'published'),
      ('${id("2", 2)}', 'older', 'Older', 'mini_album', '2024-03-25', 'published'),
      ('${id("2", 3)}', 'draft-album', 'Draft album', 'mini_album', '2026-01-01', 'draft'),
      ('${id("2", 4)}', 'no-date', 'No date', 'digital_single', null, 'published'),
      ('${id("2", 5)}', 'two-leads', 'Two leads', 'mini_album', '2025-06-16', 'published');

    insert into tracks (album_id, track_no, title, is_title_track) values
      ('${id("2", 1)}', 1, 'Newer (title)', true),
      ('${id("2", 1)}', 2, 'B-side', false),
      ('${id("2", 2)}', 1, 'Opener', false),
      ('${id("2", 5)}', 1, 'First lead', true),
      ('${id("2", 5)}', 2, 'Second lead', true);

    insert into events (id, title, event_type, starts_at, city, source_url, is_cancelled, status) values
      ('${id("4", 1)}', 'Tokyo stop', 'concert', '2026-07-23T09:00Z', 'Tokyo', '${SOURCE}', false, 'published'),
      ('${id("4", 2)}', 'Draft stop', 'concert', '2026-09-01T09:00Z', 'Busan', null, false, 'draft'),
      ('${id("4", 3)}', 'Cancelled stop', 'concert', '2026-09-10T09:00Z', null, '${SOURCE}', true, 'published'),
      ('${id("4", 4)}', 'No shows yet', 'other', '2026-10-01T09:00Z', null, '${SOURCE}', false, 'published');

    insert into event_shows (event_id, starts_at) values
      ('${id("4", 1)}', '2026-07-26T09:00Z'),
      ('${id("4", 1)}', '2026-07-23T09:00Z'),
      ('${id("4", 2)}', '2026-09-01T09:00Z'),
      ('${id("4", 3)}', '2026-09-10T09:00Z');
  `);
});
afterAll(async () => {
  await pg.close();
});

const setPage = (status: string, title = "About ILLIT") =>
  pg.query(
    `insert into pages (slug, title, body_md, status) values ('about', $1, 'Body **text**', $2)
     on conflict (slug) do update set title = $1, status = $2`,
    [title, status],
  );

describe("about page row", () => {
  it("is null when the about page does not exist", async () => {
    const data = await asGuest((db) => readAbout(db));
    expect(data.page).toBeNull();
  });

  it("hides a draft about page from a guest", async () => {
    await setPage("draft");
    const data = await asGuest((db) => readAbout(db));
    expect(data.page).toBeNull();
  });

  it("returns the published about page with its title and body", async () => {
    await setPage("published", "About us");
    const data = await asGuest((db) => readAbout(db));
    expect(data.page).toEqual({ title: "About us", bodyMd: "Body **text**" });
  });

  it("does not return a published page with another slug", async () => {
    await pg.exec(
      `delete from pages where slug = 'about';
       insert into pages (slug, title, body_md, status) values ('privacy', 'Privacy', 'x', 'published')`,
    );
    const data = await asGuest((db) => readAbout(db));
    expect(data.page).toBeNull();
  });
});

describe("member count", () => {
  it("counts published members only", async () => {
    const data = await asGuest((db) => readAbout(db));
    expect(data.memberCount).toBe(2);
  });

  it("is zero when no member is published", async () => {
    const empty = await createMigratedDb();
    try {
      const data = await as(empty, null, (tx) => readAbout(guestDb(tx)));
      expect(data.memberCount).toBe(0);
    } finally {
      await empty.close();
    }
  });
});

describe("timeline sources", () => {
  it("returns published, dated releases oldest first, and hides drafts and undated ones", async () => {
    const { releases } = await asGuest((db) => readAbout(db));
    expect(releases.map((r) => r.slug)).toEqual([
      "older",
      "two-leads",
      "newer",
    ]);
  });

  it("gives a release its type, date and lead track", async () => {
    const { releases } = await asGuest((db) => readAbout(db));
    expect(releases.find((r) => r.slug === "newer")).toEqual({
      slug: "newer",
      title: "Newer",
      albumType: "single_album",
      releaseDate: "2025-11-24",
      leadTrack: "Newer (title)",
    });
    expect(releases.find((r) => r.slug === "older")!.leadTrack).toBeNull();
  });

  it("lists a release once, with its first title track, when it has two", async () => {
    const { releases } = await asGuest((db) => readAbout(db));
    const two = releases.filter((r) => r.slug === "two-leads");
    expect(two).toHaveLength(1);
    expect(two[0].leadTrack).toBe("First lead");
  });

  it("returns published events that were not cancelled, with their shows in time order", async () => {
    const { events } = await asGuest((db) => readAbout(db));
    expect(events.map((e) => e.title).sort()).toEqual([
      "No shows yet",
      "Tokyo stop",
    ]);
    expect(events.find((e) => e.title === "Tokyo stop")).toMatchObject({
      city: "Tokyo",
      sourceUrl: SOURCE,
      eventType: "concert",
      shows: ["2026-07-23T09:00:00.000Z", "2026-07-26T09:00:00.000Z"],
    });
  });

  it("falls back to the event's own start when it has no show rows", async () => {
    const { events } = await asGuest((db) => readAbout(db));
    expect(events.find((e) => e.title === "No shows yet")!.shows).toEqual([
      "2026-10-01T09:00:00.000Z",
    ]);
  });
});

describe("result shape", () => {
  it("survives the JSON cache unchanged", async () => {
    const data = await asGuest((db) => readAbout(db));
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });

  it("is empty when nothing is published", async () => {
    const empty = await createMigratedDb();
    try {
      const data = await as(empty, null, (tx) => readAbout(guestDb(tx)));
      expect(data).toEqual({
        page: null,
        memberCount: 0,
        releases: [],
        events: [],
      });
    } finally {
      await empty.close();
    }
  });
});

describe("guest access", () => {
  it("a guest cannot read draft rows directly", async () => {
    await setPage("draft");
    const rows = await asGuest(async (db) => ({
      pages: (await db.select().from(schema.pages)).map((p) => p.slug),
      members: (await db.select().from(schema.members)).map((m) => m.slug),
      albums: (await db.select().from(schema.albums)).map((a) => a.slug),
      events: (await db.select().from(schema.events)).map((e) => e.title),
    }));
    expect(rows.pages).not.toContain("about");
    expect(rows.members).not.toContain("hidden");
    expect(rows.albums).not.toContain("draft-album");
    expect(rows.events).not.toContain("Draft stop");
  });
});
