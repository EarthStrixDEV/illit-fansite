import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createMigratedDb } from "./helpers";

let db: PGlite;
beforeAll(async () => {
  db = await createMigratedDb();
});
afterAll(async () => {
  await db.close();
});

/** One call as a request would make it: its own transaction on site_app. */
const hit = (
  bucket: string,
  key: string,
  max: number,
  windowSec: number,
  user: string | null = null,
) =>
  as(db, user, async (tx) => {
    const { rows } = await tx.query<{ ok: boolean }>(
      "select app.rate_limit_hit($1, $2, $3, $4) as ok",
      [bucket, key, max, windowSec],
    );
    return rows[0].ok;
  });

describe("app.rate_limit_hit", () => {
  it("allows `max` hits in a window, then refuses", async () => {
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await hit("t-window", "k", 3, 60));
    expect(results).toEqual([true, true, true, false, false]);
  });

  it("keeps keys and buckets apart", async () => {
    expect(await hit("t-iso", "a", 1, 60)).toBe(true);
    expect(await hit("t-iso", "a", 1, 60)).toBe(false);
    expect(await hit("t-iso", "b", 1, 60)).toBe(true); // other key
    expect(await hit("t-iso-2", "a", 1, 60)).toBe(true); // other bucket
  });

  it("starts a fresh window once the old one has ended", async () => {
    expect(await hit("t-reset", "k", 1, 60)).toBe(true);
    expect(await hit("t-reset", "k", 1, 60)).toBe(false);
    // Age the window as the owner (a real clock would take 60 s).
    await db.exec(
      "update rate_limits set window_start = now() - interval '61 seconds' where bucket = 't-reset'",
    );
    expect(await hit("t-reset", "k", 1, 60)).toBe(true);
    expect(await hit("t-reset", "k", 1, 60)).toBe(false);
    const { rows } = await db.query<{ hits: number }>(
      "select hits from rate_limits where bucket = 't-reset' and key = 'k'",
    );
    expect(rows[0].hits).toBe(2);
  });

  it("deletes expired rows of the bucket it is called for, and only those", async () => {
    await hit("t-clean", "old", 5, 60);
    await hit("t-keep", "old", 5, 60);
    await db.exec(
      "update rate_limits set window_start = now() - interval '1 hour' where key = 'old'",
    );
    await hit("t-clean", "new", 5, 60);
    const { rows } = await db.query<{ bucket: string; key: string }>(
      "select bucket, key from rate_limits where bucket in ('t-clean', 't-keep') order by bucket, key",
    );
    expect(rows).toEqual([
      { bucket: "t-clean", key: "new" },
      { bucket: "t-keep", key: "old" },
    ]);
  });

  it("works for guests and signed-in users alike", async () => {
    expect(await hit("t-roles", "ip:1.2.3.4", 1, 60, null)).toBe(true);
    expect(await hit("t-roles", "u:fan", 1, 60, "u-fan")).toBe(true);
  });

  it("rejects nonsense arguments", async () => {
    await expect(hit("t-bad", "k", 0, 60)).rejects.toThrow(/bad rate limit/);
    await expect(hit("t-bad", "k", 1, 0)).rejects.toThrow(/bad rate limit/);
  });
});

describe("rate_limits table", () => {
  it("has RLS on and site_app cannot read or write it directly", async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where relname = 'rate_limits'",
    );
    expect(rows[0].relrowsecurity).toBe(true);
    await expect(
      as(db, null, (tx) => tx.query("select * from rate_limits")),
    ).rejects.toThrow(/permission denied|row-level security/);
    await expect(
      as(db, null, (tx) =>
        tx.query(
          "insert into rate_limits (bucket, key, window_start) values ('x', 'y', now())",
        ),
      ),
    ).rejects.toThrow(/permission denied|row-level security/);
    await expect(
      as(db, null, (tx) => tx.query("delete from rate_limits")),
    ).rejects.toThrow(/permission denied|row-level security/);
  });
});
