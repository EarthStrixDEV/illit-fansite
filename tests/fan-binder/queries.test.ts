import type { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recordNewTradeMatches } from "@/lib/fan/binder-cron";
import {
  getBinderCards,
  getMyTrades,
  getTradeMatches,
  listBinderAlbums,
  sendTradeRequest,
  setCardState,
  updateTrade,
} from "@/lib/fan/binder-queries";
import type { TradeCommand } from "@/lib/fan/binder-logic";
import { sqlState } from "@/lib/fan/errors";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BANNED,
  BOB,
  CARA,
  ID,
  NONAME,
  ownerDb,
  reset,
  seedFixture,
  setSlots,
  withUserOn,
} from "./helpers";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedFixture(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(() => reset(pg));

const cardsOf = async (user: string, album = ID.albumNew) =>
  withUserOn(pg, user, (db) => getBinderCards(db, user, album));
const stateOf = async (user: string, card: string) =>
  (await cardsOf(user)).find((c) => c.id === card)?.state;
const activity = async (user: string, kind: string) =>
  Number(
    (
      await pg.query<{ n: number }>(
        "select count(*)::int as n from fan_activity where user_id = $1 and kind = $2",
        [user, kind],
      )
    ).rows[0].n,
  );
/** The SQLSTATE a write raises (the trade guard's 42501 / 23514), or null when it did not raise. */
const raised = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
    return null;
  } catch (e) {
    return sqlState(e);
  }
};
const cmd = (user: string, id: string, c: TradeCommand) =>
  withUserOn(pg, user, (db) => updateTrade(db, user, id, c));
const myTrades = (user: string) =>
  withUserOn(pg, user, (db) => getMyTrades(db, user));
const matches = (user: string, album: string | null = null) =>
  withUserOn(pg, user, (db) => getTradeMatches(db, album, 3));
const send = (user: string, partner: string, give: string, get: string) =>
  withUserOn(pg, user, (db) =>
    sendTradeRequest(db, user, {
      partnerId: partner,
      giveCardId: give,
      getCardId: get,
    }),
  );

describe("albums and cards", () => {
  it("lists albums with published cards of published members, newest first", async () => {
    const albums = await withUserOn(pg, ALICE, (db) => listBinderAlbums(db));
    expect(albums.map((a) => [a.id, a.cards])).toEqual([
      [ID.albumNew, 3], // the draft card and the draft member's card are not counted
      [ID.albumOld, 1],
    ]); // the empty album and the draft album are not listed
  });

  it("gives the published cards in order, all missing, with no image when none is licensed", async () => {
    const cards = await cardsOf(ALICE);
    expect(cards.map((c) => c.id)).toEqual([ID.pc1, ID.pc2, ID.pc3]);
    expect(cards.every((c) => c.state === "missing" && c.image === null)).toBe(
      true,
    );
    expect(cards[0]).toMatchObject({
      memberName: "Sample Member 1",
      color: "#FFB3D1",
      version: "A",
    });
  });

  it("shows a licensed image, never a TODO one", async () => {
    await pg.exec(`
      insert into media (id, path, url, mime_type, alt, credit, kind, license) values
        ('${ID.mediaLicensed}', 'sample/a.jpg', 'https://example.test/a.jpg', 'image/jpeg', 'Sample card', 'Sample credit', 'graphics', 'licensed'),
        ('${ID.mediaTodo}', 'sample/b.jpg', 'https://example.test/b.jpg', 'image/jpeg', null, 'Sample credit', 'graphics', 'todo');
      update photocards set image_id = '${ID.mediaLicensed}' where id = '${ID.pc1}';
      update photocards set image_id = '${ID.mediaTodo}' where id = '${ID.pc2}';
    `);
    try {
      const cards = await cardsOf(ALICE);
      expect(cards[0].image).toEqual({
        url: "https://example.test/a.jpg",
        alt: "Sample card",
        credit: "Sample credit",
      });
      expect(cards[1].image).toBeNull();
    } finally {
      await pg.exec(
        `update photocards set image_id = null; delete from media;`,
      );
    }
  });
});

describe("cycling a slot", () => {
  it("have logs the card once, want and missing change the row, flipping back does not farm the counter", async () => {
    const set = (card: string, s: "missing" | "have" | "want", user = ALICE) =>
      withUserOn(pg, user, (db) => setCardState(db, user, card, s));
    expect(await set(ID.pc1, "have")).toBe(true);
    expect(await stateOf(ALICE, ID.pc1)).toBe("have");
    expect(await activity(ALICE, "card")).toBe(1);
    expect(await set(ID.pc1, "want")).toBe(true);
    expect(await stateOf(ALICE, ID.pc1)).toBe("want");
    expect(await set(ID.pc1, "have")).toBe(true);
    expect(await activity(ALICE, "card")).toBe(1);
    expect(await set(ID.pc1, "missing")).toBe(true);
    expect(await stateOf(ALICE, ID.pc1)).toBe("missing");
    expect(
      (await pg.query("select 1 from fan_cards where user_id = $1", [ALICE]))
        .rows,
    ).toHaveLength(0);
  });

  it("refuses a draft card, a draft member's card and an unknown card", async () => {
    for (const card of [
      ID.pcDraft,
      ID.pcDraftMember,
      "c0000000-0000-4000-8000-0000000000ff",
    ]) {
      expect(
        await withUserOn(pg, ALICE, (db) =>
          setCardState(db, ALICE, card, "have"),
        ),
      ).toBe(false);
    }
    expect((await pg.query("select 1 from fan_cards")).rows).toHaveLength(0);
  });

  it("keeps one fan's binder invisible to another", async () => {
    await withUserOn(pg, BOB, (db) => setCardState(db, BOB, ID.pc2, "have"));
    expect(await stateOf(ALICE, ID.pc2)).toBe("missing");
    expect(await stateOf(BOB, ID.pc2)).toBe("have");
  });

  it("will not write for a banned fan (the activity log refuses)", async () => {
    expect(
      await raised(() =>
        withUserOn(pg, BANNED, (db) =>
          setCardState(db, BANNED, ID.pc1, "have"),
        ),
      ),
    ).toBe("42501");
    expect(
      (await pg.query("select 1 from fan_cards where user_id = $1", [BANNED]))
        .rows,
    ).toHaveLength(0);
  });
});

describe("trade matching", () => {
  it("matches two fans who each have what the other wants, from both sides, and nobody else", async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
    await setSlots(pg, CARA, [ID.pc2], [ID.pc3]); // has what Alice wants, but wants a card Alice does not have
    const a = await matches(ALICE);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({
      partnerId: BOB,
      partnerName: "Bob Sample",
      options: 1,
      give: { id: ID.pc1, memberName: "Sample Member 1", version: "A" },
      get: { id: ID.pc2, memberName: "Sample Member 2", version: "A" },
    });
    const b = await matches(BOB, ID.albumNew);
    expect(b[0]).toMatchObject({
      partnerId: ALICE,
      give: { id: ID.pc2 },
      get: { id: ID.pc1 },
    });
    expect(await matches(CARA)).toEqual([]);
    expect(await matches(ALICE, ID.albumOld)).toEqual([]); // other album: both cards must be in it
  });

  it("ignores draft cards and counts several swaps per partner as one row", async () => {
    await setSlots(pg, ALICE, [ID.pc1, ID.pc3], [ID.pc2, ID.pcDraft]);
    await setSlots(pg, BOB, [ID.pc2, ID.pcDraft], [ID.pc1, ID.pc3]);
    const a = await matches(ALICE);
    expect(a).toHaveLength(1);
    expect(a[0].options).toBe(2); // pc1<->pc2 and pc3<->pc2; the swaps with the draft card are not offered
    expect(a[0].get.id).toBe(ID.pc2);
  });

  it("names a partner without a display name 'GLLIT fan' and never matches a banned fan", async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, NONAME, [ID.pc2], [ID.pc1]);
    expect((await matches(ALICE))[0].partnerName).toBe("GLLIT fan");
    await setSlots(pg, BANNED, [ID.pc2], [ID.pc1]);
    await pg.query("delete from fan_cards where user_id = $1", [NONAME]);
    expect(await matches(ALICE)).toEqual([]);
  });

  it("gives a guest nothing", async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
    expect(
      await withUserOn(pg, null, (db) => getTradeMatches(db, null, 3)),
    ).toEqual([]);
  });
});

describe("trade lifecycle", () => {
  const arrange = async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
  };

  it("sends a request only for a real match, and not twice", async () => {
    await arrange();
    expect((await send(ALICE, CARA, ID.pc1, ID.pc2)).ok).toBe(false); // Cara is not a match
    expect((await send(ALICE, BOB, ID.pc1, ID.pc3)).ok).toBe(false); // wrong cards
    expect((await send(ALICE, BOB, ID.pc1, ID.pc2)).ok).toBe(true);
    expect((await send(ALICE, BOB, ID.pc1, ID.pc2)).ok).toBe(false); // already open
    expect((await send(BOB, ALICE, ID.pc2, ID.pc1)).ok).toBe(false); // the reverse is already open
    expect(await matches(ALICE)).toEqual([]); // an open trade takes the pair out of the match list
    const mine = await myTrades(ALICE);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      state: "pending",
      outgoing: true,
      partnerName: "Bob Sample",
      give: "Sample Member 1 ver. A",
      get: "Sample Member 2 ver. A",
    });
    expect((await myTrades(BOB))[0]).toMatchObject({
      outgoing: false,
      give: "Sample Member 2 ver. A",
      get: "Sample Member 1 ver. A",
    });
    expect(await myTrades(CARA)).toEqual([]);
  });

  it("walks pending -> accepted -> shipped -> done with the party rules and one rating per side", async () => {
    await arrange();
    await send(ALICE, BOB, ID.pc1, ID.pc2);
    const [t] = await myTrades(ALICE);

    expect(await raised(() => cmd(ALICE, t.id, { kind: "accept" }))).toBe(
      "42501",
    ); // only the recipient accepts
    expect((await cmd(CARA, t.id, { kind: "cancel" })).ok).toBe(false); // not a party: RLS hides the row
    expect((await cmd(BOB, t.id, { kind: "accept" })).ok).toBe(true);
    expect((await cmd(BOB, t.id, { kind: "receive" })).ok).toBe(false); // not shipped yet
    expect(
      (await cmd(ALICE, t.id, { kind: "ship", trackingNo: "SAMPLE123" })).ok,
    ).toBe(true);
    expect((await myTrades(ALICE))[0]).toMatchObject({
      state: "shipped",
      trackingNo: "SAMPLE123",
      shippedByMe: true,
    });
    expect((await myTrades(BOB))[0]).toMatchObject({ shippedByMe: false });
    expect(await raised(() => cmd(ALICE, t.id, { kind: "receive" }))).toBe(
      "42501",
    ); // the shipper cannot confirm delivery
    expect((await cmd(BOB, t.id, { kind: "rate", rating: 5 })).ok).toBe(false); // not done yet
    expect((await cmd(BOB, t.id, { kind: "receive" })).ok).toBe(true);
    expect((await cmd(ALICE, t.id, { kind: "rate", rating: 4 })).ok).toBe(true);
    expect((await cmd(BOB, t.id, { kind: "rate", rating: 5 })).ok).toBe(true);
    expect(
      await raised(() => cmd(ALICE, t.id, { kind: "rate", rating: 1 })),
    ).toBe("23514"); // rated once only
    expect((await myTrades(ALICE))[0]).toMatchObject({
      state: "done",
      myRating: 4,
      theirRating: 5,
    });
    expect((await myTrades(BOB))[0]).toMatchObject({
      state: "done",
      myRating: 5,
      theirRating: 4,
    });
    expect((await cmd(ALICE, t.id, { kind: "cancel" })).ok).toBe(false); // done cannot be cancelled
  });

  it("lets either side cancel a pending trade, and a cancelled trade drops out and does not block a new one", async () => {
    await arrange();
    await send(ALICE, BOB, ID.pc1, ID.pc2);
    const [t] = await myTrades(BOB);
    expect((await cmd(BOB, t.id, { kind: "cancel" })).ok).toBe(true);
    expect(await myTrades(ALICE)).toEqual([]);
    expect(await matches(ALICE)).toHaveLength(1);
    expect((await send(ALICE, BOB, ID.pc1, ID.pc2)).ok).toBe(true);
  });

  it("will not ship without a tracking number at the database level either", async () => {
    await arrange();
    await send(ALICE, BOB, ID.pc1, ID.pc2);
    const [t] = await myTrades(ALICE);
    await cmd(BOB, t.id, { kind: "accept" });
    expect(
      await raised(() => cmd(ALICE, t.id, { kind: "ship", trackingNo: "  " })),
    ).toBe("23514");
  });
});

describe("recording matches for the cron", () => {
  it("records each new match once (scoped to the fixture fans) and never twice", async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
    const db = ownerDb(pg);
    const first = await recordNewTradeMatches(db, [ALICE, BOB]);
    expect(first).toMatchObject({ recorded: 2, users: 2 });
    expect([...first.recipients].sort()).toEqual([ALICE, BOB]);
    expect(await recordNewTradeMatches(db, [ALICE, BOB])).toMatchObject({
      recorded: 0,
      users: 0,
    });
    expect(
      (await pg.query("select 1 from trade_match_notices")).rows,
    ).toHaveLength(2);
  });

  it("without a scope it takes every match, leaves banned fans out, and is idempotent", async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
    await setSlots(pg, BANNED, [ID.pc2], [ID.pc1]);
    const db = ownerDb(pg);
    const first = await recordNewTradeMatches(db);
    expect(first.recorded).toBe(2); // Alice <-> Bob only
    expect(first.recipients).not.toContain(BANNED);
    expect((await recordNewTradeMatches(db)).recorded).toBe(0);
    // a new pair shows up on the next run only
    await setSlots(pg, CARA, [ID.pc3], [ID.pc1]);
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc3]);
    expect((await recordNewTradeMatches(db)).recorded).toBe(2);
  });

  it("is closed to fans: site_app cannot read the notices or call the match core", async () => {
    const fan = (q: ReturnType<typeof sql>) => () =>
      withUserOn(pg, ALICE, (db) => db.execute(q));
    expect(await raised(fan(sql`select * from trade_match_notices`))).toBe(
      "42501",
    );
    expect(
      await raised(fan(sql`select * from app.trade_pairs(null, null)`)),
    ).toBe("42501");
  });
});
