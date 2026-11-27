import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { AiDraft } from "@/lib/blog/ai-output";
import { createMigratedDb } from "../db/helpers";

/** 2026-07-20 09:00 in Bangkok: the cron's moment. Run date 2026-07-20. */
export const NOW = new Date("2026-07-20T02:00:00Z");
export const RUN_DATE = "2026-07-20";

export const ID = {
  eventNext: "e0000000-0000-0000-0000-000000000001",
  eventLater: "e0000000-0000-0000-0000-000000000002",
  eventDraft: "e0000000-0000-0000-0000-000000000003",
  eventCancelled: "e0000000-0000-0000-0000-000000000004",
  eventPast: "e0000000-0000-0000-0000-000000000005",
  albumNew: "a0000000-0000-0000-0000-000000000001",
  albumOld: "a0000000-0000-0000-0000-000000000002",
  albumDraft: "a0000000-0000-0000-0000-000000000003",
  albumFuture: "a0000000-0000-0000-0000-000000000004",
  memberA: "b0000000-0000-0000-0000-000000000001",
  memberDraft: "b0000000-0000-0000-0000-000000000002",
};

export type TestDb = ReturnType<typeof createTestDb>;
export const createTestDb = (pg: PGlite) => drizzle(pg, { schema });

/** Obviously fake data (Test EP, Test Member): nothing here is real member or release information. */
const FIXTURE_SQL = `
  insert into tags (slug, name) values
    ('era-recap', 'Era Recap'), ('trivia', 'Trivia'), ('song-analysis', 'Song Analysis'), ('fun', 'Fun');

  insert into events (id, title, event_type, starts_at, timezone, venue, city, country, source_url, is_cancelled, status) values
    ('${ID.eventNext}', 'Test Fan Meeting', 'fanmeet', '2026-07-25T09:00:00Z', 'Asia/Seoul', 'Test Hall', 'Seoul', 'South Korea', 'https://example.test/next', false, 'published'),
    ('${ID.eventLater}', 'Test Festival', 'festival', '2026-08-30T09:00:00Z', 'Asia/Tokyo', 'Test Park', 'Tokyo', 'Japan', 'https://example.test/later', false, 'published'),
    ('${ID.eventDraft}', 'Draft Test Show', 'concert', '2026-07-22T09:00:00Z', 'Asia/Seoul', null, null, null, null, false, 'draft'),
    ('${ID.eventCancelled}', 'Cancelled Test Show', 'concert', '2026-07-23T09:00:00Z', 'Asia/Seoul', null, null, null, 'https://example.test/cancelled', true, 'published'),
    ('${ID.eventPast}', 'Past Test Show', 'concert', '2026-07-01T09:00:00Z', 'Asia/Seoul', null, null, null, 'https://example.test/past', false, 'published');

  insert into albums (id, slug, title, album_type, release_date, description, spotify_url, tracklist_complete, status) values
    ('${ID.albumNew}', 'test-ep-one', 'Test EP One', 'mini_album', '2026-06-16', 'A test description.', 'https://example.test/spotify/one', true, 'published'),
    ('${ID.albumOld}', 'test-ep-old', 'Test EP Old', 'mini_album', '2025-03-25', null, null, false, 'published'),
    ('${ID.albumDraft}', 'test-ep-draft', 'Draft Test EP', 'mini_album', '2026-07-01', null, null, false, 'draft'),
    ('${ID.albumFuture}', 'test-ep-future', 'Future Test EP', 'mini_album', '2026-09-01', null, null, false, 'published');

  insert into tracks (album_id, track_no, title, is_title_track) values
    ('${ID.albumNew}', 1, 'Test Title Track', true),
    ('${ID.albumNew}', 2, 'Test B-side', false),
    ('${ID.albumOld}', 1, 'Old Test Title', true),
    ('${ID.albumDraft}', 1, 'Unreleased Test Song', true);

  insert into members (id, slug, stage_name, color_hex, sort_order, status) values
    ('${ID.memberA}', 'test-member-a', 'Test Member A', '#FF0000', 1, 'published'),
    ('${ID.memberDraft}', 'test-member-draft', 'Draft Test Member', '#00FF00', 2, 'draft');

  -- The database refuses an unsourced fact on a published member, so triggers are off for this insert:
  -- the context query must hold the line on its own too.
  set session_replication_role = replica;
  insert into member_facts (member_id, label, value, source_url, sort_order) values
    ('${ID.memberA}', 'Test label one', 'sourced value one', 'https://example.test/m1', 1),
    ('${ID.memberA}', 'Test label two', 'unsourced value two', null, 2),
    ('${ID.memberA}', 'Test label three', 'blank-source value three', '   ', 3),
    ('${ID.memberA}', 'Test label four', 'sourced value four', 'https://example.test/m4', 4),
    ('${ID.memberDraft}', 'Draft label', 'draft member value', 'https://example.test/d1', 1);
  set session_replication_role = origin;
`;

/** A fresh migrated database with the fixture rows and the AI settings on. */
export async function createFixtureDb(): Promise<PGlite> {
  const pg = await createMigratedDb();
  await pg.exec(FIXTURE_SQL);
  await setSettings(pg, {});
  return pg;
}

/** Writes the AI settings (enabled, schedule topic only) with `overrides` on top. */
export async function setSettings(
  pg: PGlite,
  overrides: Record<string, unknown>,
) {
  const values: Record<string, unknown> = {
    ai_enabled: true,
    ai_topics: ["schedule"],
    ai_prompt:
      "You write a short daily draft for the test fan blog. ADMIN-PROMPT-MARKER.",
    ...overrides,
  };
  await pg.exec("delete from site_settings");
  for (const [key, value] of Object.entries(values)) {
    await pg.query("insert into site_settings (key, value) values ($1, $2)", [
      key,
      JSON.stringify(value),
    ]);
  }
}

/** Clears what a run writes, so each test starts from the fixture. */
export async function resetRuns(pg: PGlite) {
  await pg.exec(
    "delete from ai_jobs; delete from post_tags; delete from posts;",
  );
}

export const goodDraft = (overrides: Partial<AiDraft> = {}): AiDraft => ({
  title: "Test Fan Meeting Is Coming",
  tag: "fun",
  excerpt: "A friendly reminder about the next test event.",
  paragraphs: [
    {
      text: "The Test Fan Meeting is coming up at Test Hall in Seoul.",
      sourceIds: [`event:${ID.eventNext}`],
    },
    {
      text: "GLLIT, mark your calendars.",
      sourceIds: ["fandom"],
    },
  ],
  ...overrides,
});
