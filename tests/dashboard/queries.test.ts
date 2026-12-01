import { drizzle } from "drizzle-orm/pglite";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import {
  loadActivity,
  loadAiWaiting,
  loadDashboard,
  loadDraftCounts,
  loadUpcomingEvents,
} from "@/lib/dashboard/queries";
import { as, createMigratedDb } from "../db/helpers";

const NOW = new Date("2026-11-29T05:00:00.000Z");
const at = (hours: number) =>
  new Date(NOW.getTime() + hours * 3_600_000).toISOString();

let pg: PGlite;
const db = () => drizzle(pg, { schema });

beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('u-editor', 'Mina', 'editor'), ('u-fan', 'Fan', 'fan');
    insert into media (id, path, url, mime_type, credit, license) values
      ('00000000-0000-0000-0000-00000000000a', 'a.jpg', 'https://blob/a.jpg', 'image/jpeg', 'Credit', 'own');

    insert into members (slug, stage_name, color_hex, status) values
      ('m-draft', 'Draft Member', '#FFFFFF', 'draft'), ('m-pub', 'Pub Member', '#000000', 'draft');
    update members set status = 'published' where slug = 'm-pub';
    insert into posts (slug, title, status) values ('p1', 'One', 'draft'), ('p2', 'Two', 'draft'), ('p3', 'Three', 'published');
    insert into pages (slug, title, status) values ('about-x', 'About X', 'draft');

    insert into events (id, title, event_type, starts_at, status, source_url, is_cancelled) values
      ('11111111-0000-0000-0000-000000000001', 'Soon', 'concert', '${at(30)}', 'published', 'https://example.com/s', false),
      ('11111111-0000-0000-0000-000000000002', 'Soon draft', 'concert', '${at(2)}', 'draft', null, false),
      ('11111111-0000-0000-0000-000000000003', 'Soon cancelled', 'concert', '${at(100)}', 'published', 'https://example.com/c', true),
      ('11111111-0000-0000-0000-000000000004', 'Too far', 'concert', '${at(24 * 8)}', 'published', 'https://example.com/f', false),
      ('11111111-0000-0000-0000-000000000005', 'Already started', 'concert', '${at(-1)}', 'published', 'https://example.com/p', false);

    insert into ai_jobs (run_date, prompt, model, state, error) values
      ('2026-11-27', 'p', 'm', 'drafted', null),
      ('2026-11-28', 'p', 'm', 'approved', null),
      ('2026-11-29', 'p', 'm', 'failed', 'The model refused to write this post');
  `);
  // Changes made by a signed-in editor are logged with their id.
  await as(pg, "u-editor", (tx) =>
    tx.query("update posts set title = 'One v2' where slug = 'p1'"),
  );
});
afterAll(async () => {
  await pg.close();
});

describe("loadDraftCounts", () => {
  it("counts draft rows per table and leaves published ones out", async () => {
    expect(await loadDraftCounts(db())).toEqual({
      members: 1,
      albums: 0,
      posts: 2,
      events: 1,
      photos: 0,
      heroSlides: 0,
      pages: 1,
    });
  });
});

describe("loadAiWaiting", () => {
  it("counts drafted jobs and reports the newest job of any state", async () => {
    expect(await loadAiWaiting(db())).toEqual({
      waiting: 1,
      last: {
        runDate: "2026-11-29",
        state: "failed",
        error: "The model refused to write this post",
      },
    });
  });

  it("is empty with no jobs", async () => {
    const empty = await createMigratedDb();
    try {
      expect(await loadAiWaiting(drizzle(empty, { schema }))).toEqual({
        waiting: 0,
        last: null,
      });
    } finally {
      await empty.close();
    }
  });
});

describe("loadUpcomingEvents", () => {
  it("returns events from now to 7 days ahead, soonest first, flagged when draft or cancelled", async () => {
    const rows = await loadUpcomingEvents(db(), NOW);
    expect(rows.map((r) => r.title)).toEqual([
      "Soon draft",
      "Soon",
      "Soon cancelled",
    ]);
    expect(rows[0]).toMatchObject({ status: "draft", isCancelled: false });
    expect(rows[2]).toMatchObject({ status: "published", isCancelled: true });
    expect(rows[1].startsAt).toBe(at(30));
  });

  it("carries the time-unknown flag so the dashboard can leave the placeholder time out", async () => {
    expect(
      (await loadUpcomingEvents(db(), NOW)).map((r) => r.timeUnknown),
    ).toEqual([false, false, false]);

    // Its own database: an update here would add rows to the activity log the other tests read.
    const own = await createMigratedDb();
    try {
      await own.exec(`
        insert into events (title, event_type, starts_at, status, source_url, time_unknown) values
          ('Day only', 'concert', '${at(30)}', 'published', 'https://example.com/d', true),
          ('With time', 'concert', '${at(40)}', 'published', 'https://example.com/t', false);
      `);
      const rows = await loadUpcomingEvents(drizzle(own, { schema }), NOW);
      expect(rows.map((r) => [r.title, r.timeUnknown])).toEqual([
        ["Day only", true],
        ["With time", false],
      ]);
    } finally {
      await own.close();
    }
  });
});

describe("loadActivity", () => {
  it("lists the newest changes first with the actor's name and the row's label", async () => {
    const rows = await loadActivity(db(), 3);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      action: "update",
      entity: "posts",
      label: "One v2",
      actor: "Mina",
    });
    // Rows written with no signed-in user (seed, cron) have no actor.
    expect(rows.some((r) => r.actor === null)).toBe(true);
  });

  it("falls back to name, headline, slug or key when a row has no title", async () => {
    const all = await loadActivity(db(), 100);
    const member = all.find((r) => r.entity === "members");
    expect(member?.label).toMatch(/Member/);
  });
});

describe("as a signed-in role", () => {
  it("an editor can read everything the dashboard shows", async () => {
    const data = await as(pg, "u-editor", (tx) =>
      loadDashboard(drizzle(tx as never, { schema }), NOW),
    );
    expect(data.drafts.posts).toBe(2);
    expect(data.events).toHaveLength(3);
    expect(data.activity.length).toBeGreaterThan(0);
    expect(data.ai.waiting).toBe(1);
  });

  it("a fan sees no activity, no AI jobs and no draft rows", async () => {
    const data = await as(pg, "u-fan", (tx) =>
      loadDashboard(drizzle(tx as never, { schema }), NOW),
    );
    expect(data.activity).toEqual([]);
    expect(data.ai).toEqual({ waiting: 0, last: null });
    expect(data.drafts.posts).toBe(0);
  });
});
