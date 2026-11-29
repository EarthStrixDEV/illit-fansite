import type { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DAILY_JOB_LIMIT } from "@/lib/fan/notice-core";
import {
  claimForReading,
  createJob,
  failJob,
  finishJob,
  getJob,
  getLatestJob,
  getReminderKinds,
  jobsToday,
  RateLimitError,
  sendToSchedule,
  setReminders,
} from "@/lib/fan/notice-queries";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BOB,
  DONE_ITEMS,
  EDITOR,
  ownerDb,
  seedJob,
  seedProfiles,
  withUserOn,
} from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createMigratedDb();
  await seedProfiles(pg);
}, 120_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec(
    "delete from event_reminders; delete from notice_jobs; delete from events",
  );
  await pg.exec("delete from media where path like 'notices/%'");
});

let n = 0;
const upload = (user: string) =>
  withUserOn(pg, user, (db) =>
    createJob(db, user, {
      path: `notices/t-${++n}.png`,
      url: `https://blob.test/notices/t-${n}.png`,
      mimeType: "image/png",
      width: 10,
      height: 20,
    }),
  );

describe("createJob", () => {
  it("stores a private media row and a queued job for the fan", async () => {
    const { id } = await upload(ALICE);
    const media = await pg.query<Record<string, unknown>>(
      "select path, credit, kind, license, uploaded_by, width, height from media where path like 'notices/t-%'",
    );
    expect(media.rows).toEqual([
      {
        path: `notices/t-${n}.png`,
        credit: "Fan upload",
        kind: "graphics",
        license: "todo",
        uploaded_by: ALICE,
        width: 10,
        height: 20,
      },
    ]);
    const job = await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, id));
    expect(job).toMatchObject({
      id,
      state: "queued",
      items: null,
      error: null,
      imageUrl: `https://blob.test/notices/t-${n}.png`,
    });
  });

  it("is not public content: guests and other fans cannot read the media row", async () => {
    await upload(ALICE);
    const rows = (user: string | null) =>
      withUserOn(pg, user, (db) =>
        db.execute(
          sql.raw("select id from media where path like 'notices/t-%'"),
        ),
      ).then((r) => (r as unknown as { rows: unknown[] }).rows.length);
    expect(await rows(ALICE)).toBe(1);
    expect(await rows(BOB)).toBe(0);
    expect(await rows(null)).toBe(0);
  });

  it("lets a fan insert media only under notices/ and only as themselves", async () => {
    const insert = (path: string, by: string) =>
      withUserOn(pg, ALICE, async (db) => {
        await db.execute(
          sql.raw(
            `insert into media (path, url, mime_type, credit, uploaded_by) values ('${path}', 'https://blob.test/x', 'image/png', 'Fan upload', '${by}')`,
          ),
        );
      });
    await expect(insert("media/not-a-notice.png", ALICE)).rejects.toThrow();
    await expect(insert("notices/forged.png", BOB)).rejects.toThrow();
    await expect(insert("notices/ok.png", ALICE)).resolves.toBeUndefined();
  });

  it("allows 10 jobs a day and refuses the 11th in SQL", async () => {
    for (let i = 0; i < DAILY_JOB_LIMIT; i++) await upload(ALICE);
    expect(await withUserOn(pg, ALICE, (db) => jobsToday(db, ALICE))).toBe(
      DAILY_JOB_LIMIT,
    );
    await expect(upload(ALICE)).rejects.toBeInstanceOf(RateLimitError);
    // The refused upload left nothing behind.
    const left = await pg.query(
      "select 1 from notice_jobs where user_id = $1",
      [ALICE],
    );
    expect(left.rows).toHaveLength(DAILY_JOB_LIMIT);
  });

  it("counts per fan and per Thai day", async () => {
    for (let i = 0; i < DAILY_JOB_LIMIT; i++)
      await seedJob(pg, ALICE, { daysAgo: 2 });
    for (let i = 0; i < DAILY_JOB_LIMIT; i++) await seedJob(pg, BOB);
    // Alice's ten jobs are two days old and do not count; Bob's today do not count for her either.
    expect(await withUserOn(pg, ALICE, (db) => jobsToday(db, ALICE))).toBe(0);
    await expect(upload(ALICE)).resolves.toHaveProperty("id");
    await expect(upload(BOB)).rejects.toBeInstanceOf(RateLimitError);
  });
});

describe("ownership", () => {
  it("a fan reads only their own jobs", async () => {
    const mine = await seedJob(pg, ALICE, {
      state: "done",
      result: DONE_ITEMS,
    });
    const theirs = await seedJob(pg, BOB, {
      state: "done",
      result: DONE_ITEMS,
    });
    expect(
      await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, mine)),
    ).not.toBeNull();
    expect(
      await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, theirs)),
    ).toBeNull();
    // Even when the code passes the wrong user id, RLS still hides the row.
    expect(
      await withUserOn(pg, ALICE, (db) => getJob(db, BOB, theirs)),
    ).toBeNull();
    expect(
      await withUserOn(pg, null, (db) => getJob(db, BOB, theirs)),
    ).toBeNull();
    expect((await withUserOn(pg, BOB, (db) => getLatestJob(db, BOB)))?.id).toBe(
      theirs,
    );
  });

  it("answers null for an id that is not a uuid", async () => {
    expect(
      await withUserOn(pg, ALICE, (db) =>
        getJob(db, ALICE, "1; drop table notice_jobs"),
      ),
    ).toBeNull();
  });

  it("site_app cannot update or delete a job: only the owner client changes state", async () => {
    const id = await seedJob(pg, ALICE);
    await expect(
      withUserOn(pg, ALICE, (db) =>
        db.execute(
          sql.raw(`update notice_jobs set state = 'done' where id = '${id}'`),
        ),
      ),
    ).rejects.toThrow();
    await expect(
      withUserOn(pg, ALICE, (db) =>
        db.execute(sql.raw(`delete from notice_jobs where id = '${id}'`)),
      ),
    ).rejects.toThrow();
  });

  it("re-validates stored results: a broken value reads as no items", async () => {
    const id = await seedJob(pg, ALICE, {
      state: "done",
      result: [{ nope: 1 }],
    });
    expect(
      (await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, id)))?.items,
    ).toBeNull();
  });
});

describe("state changes (owner client)", () => {
  it("claims a queued job once, then finishes it", async () => {
    const id = await seedJob(pg, ALICE);
    const owner = ownerDb(pg);
    expect(await claimForReading(owner, id, ALICE, "model-x")).toBe(true);
    expect(await claimForReading(owner, id, ALICE, "model-x")).toBe(false); // a double click
    await finishJob(owner, id, [
      { title_ko: "가", title_th: "ก", starts_at: null, confidence: 0.5 },
    ]);
    const job = await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, id));
    expect(job).toMatchObject({
      state: "done",
      model: "model-x",
      items: [{ title_ko: "가" }],
    });
    expect(await claimForReading(owner, id, ALICE, "model-x")).toBe(false); // done stays done
  });

  it("does not claim another fan's job", async () => {
    const id = await seedJob(pg, BOB);
    expect(await claimForReading(ownerDb(pg), id, ALICE, "m")).toBe(false);
  });

  it("a failed job can be claimed again and keeps a short message", async () => {
    const id = await seedJob(pg, ALICE);
    const owner = ownerDb(pg);
    await claimForReading(owner, id, ALICE, "m");
    await failJob(owner, id, "x".repeat(500));
    const failed = await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, id));
    expect(failed?.state).toBe("failed");
    expect(failed?.error).toHaveLength(300);
    expect(await claimForReading(owner, id, ALICE, "m")).toBe(true);
    expect(
      (await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, id)))?.error,
    ).toBeNull();
  });

  it("finish and fail only touch a job that is being read", async () => {
    const id = await seedJob(pg, ALICE, { state: "queued" });
    await finishJob(ownerDb(pg), id, []);
    await failJob(ownerDb(pg), id, "x");
    expect(
      (await withUserOn(pg, ALICE, (db) => getJob(db, ALICE, id)))?.state,
    ).toBe("queued");
  });
});

describe("reminders", () => {
  const before = Date.parse("2030-05-04T00:00:00Z");
  const set = (
    user: string,
    id: string,
    kind: "1h" | "15m" | "vote",
    on: boolean,
    now = before,
  ) => withUserOn(pg, user, (db) => setReminders(db, user, id, kind, on, now));
  const kinds = (user: string, id: string) =>
    withUserOn(pg, user, (db) => getReminderKinds(db, user, id));

  it("saves one reminder per timed line, from the stored time", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    expect(await set(ALICE, id, "1h", true)).toBe(1); // the line without a time has none
    const rows = await pg.query(
      "select item_index, kind, remind_at from event_reminders",
    );
    expect(rows.rows).toEqual([
      {
        item_index: 0,
        kind: "1h",
        remind_at: new Date("2030-05-04T07:00:00Z"),
      },
    ]);
    expect(await kinds(ALICE, id)).toEqual(["1h"]);
  });

  it("is idempotent, and switching off removes the unsent rows", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    await set(ALICE, id, "1h", true);
    await set(ALICE, id, "1h", true);
    await set(ALICE, id, "15m", true);
    expect((await pg.query("select 1 from event_reminders")).rows).toHaveLength(
      2,
    );
    await set(ALICE, id, "1h", false);
    expect(await kinds(ALICE, id)).toEqual(["15m"]);
  });

  it("reports 0 when every moment has passed and stores nothing", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    expect(
      await set(ALICE, id, "1h", true, Date.parse("2030-05-04T07:30:00Z")),
    ).toBe(0);
    expect((await pg.query("select 1 from event_reminders")).rows).toHaveLength(
      0,
    );
  });

  it("needs the fan's own finished job", async () => {
    const bobs = await seedJob(pg, BOB, { state: "done", result: DONE_ITEMS });
    const queued = await seedJob(pg, ALICE, { state: "queued" });
    expect(await set(ALICE, bobs, "1h", true)).toBeNull();
    expect(await set(ALICE, queued, "1h", true)).toBeNull();
    expect(await set(ALICE, "nope", "1h", true)).toBeNull();
  });

  it("never leaks another fan's reminders", async () => {
    const id = await seedJob(pg, ALICE, { state: "done", result: DONE_ITEMS });
    await set(ALICE, id, "vote", true);
    expect(await kinds(BOB, id)).toEqual([]);
  });
});

describe("send to /schedule", () => {
  const job = (items = DONE_ITEMS) => ({
    id: "j",
    state: "done" as const,
    model: null,
    items,
    error: null,
    createdAt: new Date(),
    imageUrl: "u",
  });

  it("lets an editor add one draft per timed line, with its show, and not twice", async () => {
    const first = await withUserOn(pg, EDITOR, (db) =>
      sendToSchedule(db, job()),
    );
    expect(first).toEqual({ created: 1, alreadyThere: 0, skippedNoTime: 1 });
    const again = await withUserOn(pg, EDITOR, (db) =>
      sendToSchedule(db, job()),
    );
    expect(again).toEqual({ created: 0, alreadyThere: 1, skippedNoTime: 1 });
    const ev = await pg.query<Record<string, unknown>>(
      "select title, status, event_type, source_url, starts_at, updated_by from events",
    );
    expect(ev.rows).toEqual([
      {
        title: "Sample line 1",
        status: "draft",
        event_type: "other",
        source_url: null,
        starts_at: new Date("2030-05-04T08:00:00Z"),
        updated_by: EDITOR,
      },
    ]);
    expect((await pg.query("select 1 from event_shows")).rows).toHaveLength(1);
  });

  it("sends only the lines asked for", async () => {
    const two = [
      DONE_ITEMS[0],
      {
        ...DONE_ITEMS[0],
        title_th: "Other",
        starts_at: "2030-05-05T08:00:00.000Z",
      },
    ];
    const out = await withUserOn(pg, EDITOR, (db) =>
      sendToSchedule(db, job(two), [1]),
    );
    expect(out.created).toBe(1);
    expect((await pg.query("select title from events")).rows).toEqual([
      { title: "Other" },
    ]);
  });

  it("is refused by the database for a fan, and nothing is written", async () => {
    await expect(
      withUserOn(pg, ALICE, (db) => sendToSchedule(db, job())),
    ).rejects.toThrow();
    expect((await pg.query("select 1 from events")).rows).toHaveLength(0);
  });
});
