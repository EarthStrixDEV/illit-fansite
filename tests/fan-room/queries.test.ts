import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readMyRoom, setItemPlaced } from "@/lib/fan/room-queries";
import { as, createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BOB,
  DRAFT,
  LAMP,
  RUG,
  SHELF,
  id,
  logCards,
  logLogin,
  seedItems,
  seedProfiles,
  withUserOn,
} from "./helpers";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedProfiles(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec(
    "delete from fan_room_items; delete from fan_activity; delete from fan_profiles",
  );
  await seedItems(pg);
});

const room = (user: string) =>
  withUserOn(pg, user, (db) => readMyRoom(db, user));
const place = (
  user: string,
  item: string,
  placed: boolean,
  placement: { x: number; y: number; z: number; rot: number } | null,
) =>
  withUserOn(pg, user, (db) =>
    setItemPlaced(db, user, item, placed, placement),
  );
const spot = { x: 1, y: 0, z: -1, rot: 90 };

describe("readMyRoom: locked and unlocked", () => {
  it("shows every published item as locked for a fan with no activity, and no draft", async () => {
    const r = await room(ALICE);
    expect(r.items.map((i) => i.slug).sort()).toEqual([
      "card-shelf",
      "desk-lamp",
      "welcome-rug",
    ]);
    expect(r.items.every((i) => !i.unlocked && !i.placed)).toBe(true);
    expect(r.totals).toEqual({});
    expect(r.nickname).toBeNull();
  });

  it("unlocks an item when the fan's activity reaches its rule, and not before", async () => {
    await logLogin(pg, ALICE);
    let r = await room(ALICE);
    const bySlug = (s: string) => r.items.find((i) => i.slug === s)!;
    expect(bySlug("welcome-rug").unlocked).toBe(true);
    expect(bySlug("desk-lamp").unlocked).toBe(false);
    expect(r.totals).toEqual({ login: 1 });

    await logLogin(pg, ALICE, id(901));
    await logLogin(pg, ALICE, id(902));
    r = await room(ALICE);
    expect(bySlug("desk-lamp").unlocked).toBe(true);
    expect(r.totals).toEqual({ login: 3 });
  });

  it("counts each card once, so the shelf needs two different cards", async () => {
    await logCards(pg, ALICE, 1);
    await logCards(pg, ALICE, 1); // the same card again: no new row
    let r = await room(ALICE);
    expect(r.totals.card).toBe(1);
    expect(r.items.find((i) => i.slug === "card-shelf")?.unlocked).toBe(false);
    await logCards(pg, ALICE, 2); // the first card again plus a second one
    r = await room(ALICE);
    expect(r.totals.card).toBe(2);
    expect(r.items.find((i) => i.slug === "card-shelf")?.unlocked).toBe(true);
  });

  it("lists the fan's unlocked items first, then the locked ones by name", async () => {
    await logLogin(pg, ALICE);
    const r = await room(ALICE);
    expect(r.items.map((i) => i.slug)).toEqual([
      "welcome-rug",
      "card-shelf",
      "desk-lamp",
    ]);
  });

  it("is per fan: another fan's unlock does not show", async () => {
    await logLogin(pg, ALICE);
    const bob = await room(BOB);
    expect(bob.items.every((i) => !i.unlocked)).toBe(true);
    expect(bob.totals).toEqual({});
  });

  it("returns the nickname from the fan profile", async () => {
    await pg.query(
      "insert into fan_profiles (user_id, nickname) values ($1, 'Sample Fan')",
      [ALICE],
    );
    expect((await room(ALICE)).nickname).toBe("Sample Fan");
  });
});

describe("readMyRoom: model URL", () => {
  it("is set for an unlocked item with a licensed .glb, and never for a locked one", async () => {
    await logLogin(pg, ALICE);
    const alice = await room(ALICE);
    expect(alice.items.find((i) => i.slug === "welcome-rug")?.modelUrl).toBe(
      "https://example.test/test.glb",
    );
    const bob = await room(BOB);
    expect(
      bob.items.find((i) => i.slug === "welcome-rug")?.modelUrl,
    ).toBeNull();
  });

  it("is dropped when the media is not a .glb or its license is still todo", async () => {
    await logLogin(pg, ALICE);
    await pg.exec("update media set license = 'todo'");
    expect(
      (await room(ALICE)).items.find((i) => i.slug === "welcome-rug")?.modelUrl,
    ).toBeNull();
    await pg.exec("update media set license = 'own', mime_type = 'image/png'");
    expect(
      (await room(ALICE)).items.find((i) => i.slug === "welcome-rug")?.modelUrl,
    ).toBeNull();
  });
});

describe("setItemPlaced: persistence", () => {
  beforeEach(async () => {
    await logLogin(pg, ALICE);
  });

  it("places an unlocked item and stores its spot", async () => {
    expect(await place(ALICE, RUG, true, spot)).toBe(true);
    const rug = (await room(ALICE)).items.find((i) => i.id === RUG)!;
    expect(rug.placed).toBe(true);
    expect(rug.placement).toEqual(spot);
  });

  it("removing puts it back in the inventory and keeps the stored spot", async () => {
    await place(ALICE, RUG, true, spot);
    expect(await place(ALICE, RUG, false, null)).toBe(true);
    const rug = (await room(ALICE)).items.find((i) => i.id === RUG)!;
    expect(rug.placed).toBe(false);
    expect(rug.placement).toEqual(spot);
  });

  it("moves a placed item when placed again with a new spot", async () => {
    await place(ALICE, RUG, true, spot);
    const next = { x: -2, y: 0, z: 2, rot: 0 };
    await place(ALICE, RUG, true, next);
    expect(
      (await room(ALICE)).items.find((i) => i.id === RUG)?.placement,
    ).toEqual(next);
  });

  it("refuses an item the fan has not unlocked, and does not create a row", async () => {
    expect(await place(ALICE, LAMP, true, spot)).toBe(false);
    const { rows } = await pg.query(
      "select 1 from fan_room_items where item_id = $1",
      [LAMP],
    );
    expect(rows).toHaveLength(0);
    expect((await room(ALICE)).items.find((i) => i.id === LAMP)?.placed).toBe(
      false,
    );
  });

  it("cannot change another fan's item", async () => {
    expect(await place(BOB, RUG, true, spot)).toBe(false);
    expect((await room(ALICE)).items.find((i) => i.id === RUG)?.placed).toBe(
      false,
    );
  });

  it("cannot place an item that is no longer published", async () => {
    await pg.exec(
      "update room_items set status = 'draft' where slug = 'welcome-rug'",
    );
    expect(await place(ALICE, RUG, true, spot)).toBe(false);
    expect((await room(ALICE)).items.some((i) => i.id === RUG)).toBe(false);
  });

  it("a draft item is never listed or placeable even if a row exists", async () => {
    await pg.query(
      "insert into fan_room_items (user_id, item_id) values ($1, $2)",
      [ALICE, DRAFT],
    );
    expect(await place(ALICE, DRAFT, true, spot)).toBe(false);
    expect((await room(ALICE)).items.some((i) => i.id === DRAFT)).toBe(false);
  });

  it("treats a stored spot outside the room as no spot, and keeps the item placed", async () => {
    await place(ALICE, RUG, true, spot);
    await pg.exec(
      `update fan_room_items set placement = '{"x": 99, "y": 0, "z": 0, "rot": 0}'`,
    );
    const rug = (await room(ALICE)).items.find((i) => i.id === RUG)!;
    expect(rug.placed).toBe(true);
    expect(rug.placement).toBeNull();
  });

  it("only touches `placed` and `placement`: the unlock time is not writable", async () => {
    await expect(
      as(pg, ALICE, (tx) =>
        tx.query("update fan_room_items set unlocked_at = now()"),
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("an unlock that arrives after a placement does not undo it", async () => {
    await place(ALICE, RUG, true, spot);
    await logCards(pg, ALICE, 2);
    const r = await room(ALICE);
    expect(r.items.find((i) => i.id === RUG)?.placed).toBe(true);
    expect(r.items.find((i) => i.id === SHELF)?.unlocked).toBe(true);
  });
});
