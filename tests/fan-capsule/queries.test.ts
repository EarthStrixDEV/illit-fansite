import type { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  countFandomLetters,
  getNickname,
  listMyLetters,
  listOpenedLetters,
  sealLetter,
} from "@/lib/fan/capsule-queries";
import { sqlState } from "@/lib/fan/errors";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BOB,
  FUTURE,
  ownerLetter,
  seedProfiles,
  withUserOn,
} from "./helpers";

let pg: PGlite;
const letter = (over: Partial<Parameters<typeof sealLetter>[2]> = {}) => ({
  toKind: "self" as const,
  paper: "sky" as const,
  body: "a sample letter",
  fanbookOptIn: false,
  ...over,
});
/** The SQLSTATE a rejected call failed with (drizzle wraps the driver's error). */
const stateOf = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: unknown) => sqlState(e) ?? "unknown",
  );

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedProfiles(pg);
});
afterAll(async () => {
  await pg.close();
});

describe("sealing", () => {
  it("seals without RETURNING, and the author cannot read the body back before open_at", async () => {
    const id = await withUserOn(pg, ALICE, (db) =>
      sealLetter(
        db,
        ALICE,
        letter({ toKind: "group", paper: "lilac", body: "see you in 2040" }),
        FUTURE,
      ),
    );
    expect(id).toMatch(/^[0-9a-f-]{36}$/);

    const row = (
      await pg.query<Record<string, unknown>>(
        "select * from capsule_letters where id = $1",
        [id],
      )
    ).rows[0];
    expect(row).toMatchObject({
      user_id: ALICE,
      to_kind: "group",
      paper: "lilac",
      body: "see you in 2040",
    });
    expect(new Date(row.open_at as string).getTime()).toBe(FUTURE.getTime());

    // sealed: not selectable by its author, even by id
    expect(
      await withUserOn(pg, ALICE, (db) => listOpenedLetters(db, ALICE)),
    ).toEqual([]);
    const direct = await withUserOn(pg, ALICE, (db) =>
      db.execute(sql`select body from capsule_letters where id = ${id}`),
    );
    expect(direct.rows).toEqual([]);
  });

  it("never lets a letter be edited or deleted, even by its author", async () => {
    const id = await withUserOn(pg, BOB, (db) =>
      sealLetter(db, BOB, letter(), FUTURE),
    );
    expect(
      await stateOf(
        withUserOn(pg, BOB, (db) =>
          db.execute(
            sql`update capsule_letters set body = 'changed' where id = ${id}`,
          ),
        ),
      ),
    ).toBe("42501");
    expect(
      await stateOf(
        withUserOn(pg, BOB, (db) =>
          db.execute(sql`delete from capsule_letters where id = ${id}`),
        ),
      ),
    ).toBe("42501");
    const row = (
      await pg.query<{ body: string }>(
        "select body from capsule_letters where id = $1",
        [id],
      )
    ).rows[0];
    expect(row?.body).toBe("a sample letter");
  });

  it("refuses a letter that is already open, someone else's id, a guest, and bad bodies", async () => {
    expect(
      await stateOf(
        withUserOn(pg, ALICE, (db) =>
          sealLetter(db, ALICE, letter(), new Date(Date.now() - 60_000)),
        ),
      ),
    ).toBe("42501");
    expect(
      await stateOf(
        withUserOn(pg, ALICE, (db) => sealLetter(db, BOB, letter(), FUTURE)),
      ),
    ).toBe("42501");
    expect(
      await stateOf(
        withUserOn(pg, ALICE, (db) =>
          sealLetter(db, ALICE, letter({ body: "" }), FUTURE),
        ),
      ),
    ).toBe("23514");
    expect(
      await stateOf(
        withUserOn(pg, ALICE, (db) =>
          sealLetter(db, ALICE, letter({ body: "x".repeat(1001) }), FUTURE),
        ),
      ),
    ).toBe("23514");
    expect(
      await stateOf(
        withUserOn(pg, null, (db) => sealLetter(db, ALICE, letter(), FUTURE)),
      ),
    ).toBe("42501");
    // exactly 1000 characters is fine
    await withUserOn(pg, BOB, (db) =>
      sealLetter(db, BOB, letter({ body: "y".repeat(1000) }), FUTURE),
    );
  });

  it("stores the fan book opt-in only for letters to the group", async () => {
    const group = await withUserOn(pg, BOB, (db) =>
      sealLetter(
        db,
        BOB,
        letter({ toKind: "group", fanbookOptIn: true }),
        FUTURE,
      ),
    );
    const self = await withUserOn(pg, BOB, (db) =>
      sealLetter(
        db,
        BOB,
        letter({ toKind: "self", fanbookOptIn: true }),
        FUTURE,
      ),
    );
    const flag = async (id: string) =>
      (
        await pg.query<{ fanbook_opt_in: boolean }>(
          "select fanbook_opt_in from capsule_letters where id = $1",
          [id],
        )
      ).rows[0].fanbook_opt_in;
    expect(await flag(group)).toBe(true);
    expect(await flag(self)).toBe(false);
  });
});

describe("reading", () => {
  it("lists metadata only, newest first, and only the fan's own letters", async () => {
    await pg.exec("delete from capsule_letters");
    const first = await withUserOn(pg, ALICE, (db) =>
      sealLetter(db, ALICE, letter({ paper: "blush" }), FUTURE),
    );
    await pg.exec("select pg_sleep(0.01)");
    const second = await withUserOn(pg, ALICE, (db) =>
      sealLetter(
        db,
        ALICE,
        letter({ toKind: "group", paper: "lemon" }),
        FUTURE,
      ),
    );

    const mine = await withUserOn(pg, ALICE, (db) => listMyLetters(db));
    expect(mine.map((l) => l.id)).toEqual([second, first]);
    expect(Object.keys(mine[0]).sort()).toEqual([
      "createdAt",
      "id",
      "openAt",
      "paper",
      "toKind",
    ]);
    expect(mine[0]).toMatchObject({
      toKind: "group",
      paper: "lemon",
      openAt: FUTURE.toISOString(),
    });
    expect(await withUserOn(pg, BOB, (db) => listMyLetters(db))).toEqual([]);
    expect(await withUserOn(pg, null, (db) => listMyLetters(db))).toEqual([]);
  });

  it("opens a letter to its author after open_at, and to nobody else", async () => {
    await pg.exec("delete from capsule_letters");
    await ownerLetter(pg, {
      user: ALICE,
      body: "opened long ago",
      openAt: "2026-01-01T00:00:00Z",
      createdAt: "2025-06-01T00:00:00Z",
    });
    await ownerLetter(pg, {
      user: ALICE,
      body: "opened recently",
      openAt: "2026-06-01T00:00:00Z",
      createdAt: "2025-07-01T00:00:00Z",
      toKind: "group",
    });
    await ownerLetter(pg, {
      user: ALICE,
      body: "still sealed",
      openAt: FUTURE.toISOString(),
    });

    const opened = await withUserOn(pg, ALICE, (db) =>
      listOpenedLetters(db, ALICE),
    );
    expect(opened.map((l) => l.body)).toEqual([
      "opened recently",
      "opened long ago",
    ]); // newest opening first
    expect(opened[0]).toMatchObject({
      toKind: "group",
      openAt: "2026-06-01T00:00:00.000Z",
      createdAt: "2025-07-01T00:00:00.000Z",
    });

    // the shelf still lists all three, including the opened ones
    expect(await withUserOn(pg, ALICE, (db) => listMyLetters(db))).toHaveLength(
      3,
    );
    // another fan sees none of it, even when asking for Alice's id
    expect(
      await withUserOn(pg, BOB, (db) => listOpenedLetters(db, ALICE)),
    ).toEqual([]);
    expect(
      await withUserOn(pg, null, (db) => listOpenedLetters(db, ALICE)),
    ).toEqual([]);
  });
});

describe("fandom capsule count", () => {
  it("counts opted-in letters to the group through the aggregate, for fans and guests alike", async () => {
    await pg.exec("delete from capsule_letters");
    expect(await withUserOn(pg, ALICE, (db) => countFandomLetters(db))).toBe(0);

    await withUserOn(pg, ALICE, (db) =>
      sealLetter(
        db,
        ALICE,
        letter({ toKind: "group", fanbookOptIn: true }),
        FUTURE,
      ),
    );
    await withUserOn(pg, ALICE, (db) =>
      sealLetter(
        db,
        ALICE,
        letter({ toKind: "group", fanbookOptIn: false }),
        FUTURE,
      ),
    );
    await withUserOn(pg, ALICE, (db) =>
      sealLetter(
        db,
        ALICE,
        letter({ toKind: "self", fanbookOptIn: true }),
        FUTURE,
      ),
    );
    await withUserOn(pg, BOB, (db) =>
      sealLetter(
        db,
        BOB,
        letter({ toKind: "group", fanbookOptIn: true }),
        FUTURE,
      ),
    );

    expect(await withUserOn(pg, ALICE, (db) => countFandomLetters(db))).toBe(2);
    expect(await withUserOn(pg, BOB, (db) => countFandomLetters(db))).toBe(2);
    expect(await withUserOn(pg, null, (db) => countFandomLetters(db))).toBe(2);
  });
});

describe("nickname", () => {
  it("is the fan's own nickname, or null before the first hub visit", async () => {
    expect(
      await withUserOn(pg, ALICE, (db) => getNickname(db, ALICE)),
    ).toBeNull();
    await pg.query(
      "insert into fan_profiles (user_id, nickname) values ($1, 'Sample Alice')",
      [ALICE],
    );
    expect(await withUserOn(pg, ALICE, (db) => getNickname(db, ALICE))).toBe(
      "Sample Alice",
    );
    // fan_profiles is private to its owner
    expect(
      await withUserOn(pg, BOB, (db) => getNickname(db, ALICE)),
    ).toBeNull();
  });
});
