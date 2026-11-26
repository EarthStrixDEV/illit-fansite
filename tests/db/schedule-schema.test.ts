import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EVENT_TYPES } from "@/lib/schedule/types";
import { as, createMigratedDb } from "./helpers";

let db: PGlite;
beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(`insert into profiles (id, role) values ('u-ed', 'editor')`);
});
afterAll(async () => {
  await db.close();
});

const insertEvent = (cols: string, vals: string) =>
  db.exec(
    `insert into events (title, event_type, starts_at, ${cols}) values ('E', 'concert', now(), ${vals})`,
  );

describe("events", () => {
  it("the database accepts exactly the types in lib/schedule/types.ts", async () => {
    for (const type of EVENT_TYPES) {
      await db.exec(
        `insert into events (title, event_type, starts_at) values ('T', '${type}', now())`,
      );
    }
    for (const bad of ["tour", "", "Concert", "music_show"]) {
      await expect(
        db.exec(
          `insert into events (title, event_type, starts_at) values ('T', '${bad}', now())`,
        ),
        bad,
      ).rejects.toThrow();
    }
  });

  it("keeps a draft without a source but refuses to publish one", async () => {
    await insertEvent("status", "'draft'");
    await expect(insertEvent("status", "'published'")).rejects.toThrow(
      /published_event_has_source/,
    );
    await expect(
      insertEvent("status, source_url", "'published', '   '"),
    ).rejects.toThrow(/published_event_has_source/);
    await insertEvent(
      "status, source_url",
      "'published', 'https://beliftlab.com/notice/1'",
    );
  });

  it("refuses to publish an existing draft that has no source, and to blank the source of a published one", async () => {
    await insertEvent("status", "'draft'");
    await expect(
      db.exec(
        `update events set status = 'published' where source_url is null`,
      ),
    ).rejects.toThrow(/published_event_has_source/);
    await expect(
      db.exec(`update events set source_url = null where status = 'published'`),
    ).rejects.toThrow(/published_event_has_source/);
  });

  it("defaults the venue time zone to Seoul", async () => {
    const { rows } = await db.query<{ timezone: string }>(
      `select timezone from events limit 1`,
    );
    expect(rows[0].timezone).toBe("Asia/Seoul");
  });
});

describe("event_shows", () => {
  const PUB = "30000000-0000-0000-0000-0000000000e1";
  const DRAFT = "30000000-0000-0000-0000-0000000000e2";

  beforeAll(async () => {
    await db.exec(`
      insert into events (id, title, event_type, starts_at, status, source_url) values
        ('${PUB}', 'Live stop', 'concert', '2026-07-23T09:00Z', 'published', 'https://example.com/n'),
        ('${DRAFT}', 'Draft stop', 'concert', '2026-08-01T09:00Z', 'draft', null);
      insert into event_shows (event_id, starts_at) values
        ('${PUB}', '2026-07-23T09:00Z'), ('${PUB}', '2026-07-25T09:00Z'), ('${DRAFT}', '2026-08-01T09:00Z');
    `);
  });

  it("guests see the shows of published events only", async () => {
    await as(db, null, async (tx) => {
      const { rows } = await tx.query<{ event_id: string }>(
        "select event_id from event_shows",
      );
      expect(rows.map((r) => r.event_id)).toEqual([PUB, PUB]);
    });
  });

  it("editors see every show and can change them; fans cannot", async () => {
    await as(db, "u-ed", async (tx) => {
      expect((await tx.query("select 1 from event_shows")).rows).toHaveLength(
        3,
      );
      await tx.query(
        `insert into event_shows (event_id, starts_at) values ('${DRAFT}', '2026-08-02T09:00Z')`,
      );
    });
    await db.exec(`insert into profiles (id) values ('u-fan')`);
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query(
          `insert into event_shows (event_id, starts_at) values ('${PUB}', '2026-09-01T09:00Z')`,
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("refuses the same show twice and removes shows with their event", async () => {
    await expect(
      db.exec(
        `insert into event_shows (event_id, starts_at) values ('${PUB}', '2026-07-23T09:00Z')`,
      ),
    ).rejects.toThrow(/duplicate|unique/i);
    await db.exec(`delete from events where id = '${DRAFT}'`);
    const { rows } = await db.query(
      `select 1 from event_shows where event_id = '${DRAFT}'`,
    );
    expect(rows).toHaveLength(0);
  });
});
