import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Db } from "@/lib/db/client";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BANNED,
  BOB,
  ID,
  reset,
  seedFixture,
  setSlots,
} from "./helpers";

// --- mocks: sign-in and the Neon connections are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | { id: string; role: "fan"; isBanned: boolean },
  /** getCurrentUser throws, like a server with no sign-in config. */
  authDown: false,
  pg: null as unknown,
  /** Every database call fails, like an unreachable Neon. */
  down: false,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => {
    if (world.authDown) throw new Error("no auth config");
    return world.user;
  },
}));

vi.mock("@/lib/db/client", async () => {
  const { withUserOn, ownerDb } = await import("./helpers");
  const guard = () => {
    if (world.down) throw new Error("database is down");
  };
  return {
    withUser: async (id: string | null, fn: (db: Db) => Promise<unknown>) => {
      guard();
      return withUserOn(world.pg as PGlite, id, fn);
    },
    adminDb: () => {
      guard();
      return ownerDb(world.pg as PGlite);
    },
  };
});

import { GET as cronGet } from "@/app/api/cron/match-trades/route";
import { PUT as putCard } from "@/app/api/fan/binder/cards/route";
import { PATCH as patchTrade } from "@/app/api/fan/trades/[id]/route";
import {
  GET as getTrades,
  POST as postTrade,
} from "@/app/api/fan/trades/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedFixture(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await reset(pg);
  world.user = { id: ALICE, role: "fan", isBanned: false };
  world.authDown = false;
  world.down = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const req = (url: string, method: string, body?: unknown) =>
  new Request(`http://test.local${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) });
const asUser = (id: string) => {
  world.user = { id, role: "fan", isBanned: false };
};

describe("PUT /api/fan/binder/cards", () => {
  const put = (body: unknown) =>
    putCard(req("/api/fan/binder/cards", "PUT", body));

  it("saves the slot and logs the card once", async () => {
    const res = await put({ photocardId: ID.pc1, state: "have" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(
      (
        await pg.query("select state from fan_cards where user_id = $1", [
          ALICE,
        ])
      ).rows,
    ).toEqual([{ state: "have" }]);
    await put({ photocardId: ID.pc1, state: "want" });
    await put({ photocardId: ID.pc1, state: "have" });
    expect(
      (await pg.query("select 1 from fan_activity where kind = 'card'")).rows,
    ).toHaveLength(1);
    expect((await put({ photocardId: ID.pc1, state: "missing" })).status).toBe(
      200,
    );
    expect((await pg.query("select 1 from fan_cards")).rows).toHaveLength(0);
  });

  it("answers 401 to a guest, 403 to a banned fan and 503 when sign-in is down", async () => {
    world.user = null;
    expect((await put({ photocardId: ID.pc1, state: "have" })).status).toBe(
      401,
    );
    world.user = { id: BANNED, role: "fan", isBanned: true };
    expect((await put({ photocardId: ID.pc1, state: "have" })).status).toBe(
      403,
    );
    world.authDown = true;
    expect((await put({ photocardId: ID.pc1, state: "have" })).status).toBe(
      503,
    );
    expect((await pg.query("select 1 from fan_cards")).rows).toHaveLength(0);
  });

  it("rejects a bad body (400) and an unpublished card (404)", async () => {
    expect((await put({ photocardId: "nope", state: "have" })).status).toBe(
      400,
    );
    expect((await put({ photocardId: ID.pc1, state: "owned" })).status).toBe(
      400,
    );
    expect(
      (
        await putCard(
          new Request("http://test.local/x", {
            method: "PUT",
            body: "not json",
          }),
        )
      ).status,
    ).toBe(400);
    expect((await put({ photocardId: ID.pcDraft, state: "have" })).status).toBe(
      404,
    );
  });

  it("answers 503 without leaking the error when the database is down", async () => {
    world.down = true;
    const res = await put({ photocardId: ID.pc1, state: "have" });
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toMatch(/database is down/);
  });
});

describe("/api/fan/trades", () => {
  const arrange = async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
  };
  const send = () =>
    postTrade(
      req("/api/fan/trades", "POST", {
        partnerId: BOB,
        giveCardId: ID.pc1,
        getCardId: ID.pc2,
      }),
    );

  it("GET gives the matches and the trades, and checks the album filter", async () => {
    await arrange();
    const res = await getTrades(req("/api/fan/trades", "GET"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.matches).toHaveLength(1);
    expect(body.matches[0]).toMatchObject({
      partnerId: BOB,
      partnerName: "Bob Sample",
    });
    expect(body.trades).toEqual([]);
    expect(
      (await getTrades(req(`/api/fan/trades?album=${ID.albumOld}`, "GET")))
        .status,
    ).toBe(200);
    expect(
      (
        await (
          await getTrades(req(`/api/fan/trades?album=${ID.albumOld}`, "GET"))
        ).json()
      ).matches,
    ).toEqual([]);
    expect(
      (await getTrades(req("/api/fan/trades?album=nope", "GET"))).status,
    ).toBe(400);
  });

  it("POST sends a request for a real match (201) and refuses a repeat or a wrong card (409)", async () => {
    await arrange();
    const sent = await send();
    expect(sent.status).toBe(201);
    expect((await sent.json()).ok).toBe(true);
    expect((await send()).status).toBe(409);
    const wrong = await postTrade(
      req("/api/fan/trades", "POST", {
        partnerId: BOB,
        giveCardId: ID.pc1,
        getCardId: ID.pc3,
      }),
    );
    expect(wrong.status).toBe(409);
    expect(
      (await postTrade(req("/api/fan/trades", "POST", { partnerId: BOB })))
        .status,
    ).toBe(400);
  });

  it("answers 401 to a guest on every method", async () => {
    world.user = null;
    expect((await getTrades(req("/api/fan/trades", "GET"))).status).toBe(401);
    expect((await send()).status).toBe(401);
    expect(
      (await patchTrade(req("/x", "PATCH", { kind: "accept" }), idCtx(ID.pc1)))
        .status,
    ).toBe(401);
  });

  it("PATCH walks the lifecycle and maps the guard's errors: 403 not allowed, 409 changed, 400 bad input", async () => {
    await arrange();
    const trade = (await (await send()).json()).id as string;
    const step = (user: string, body: unknown) => {
      asUser(user);
      return patchTrade(
        req(`/api/fan/trades/${trade}`, "PATCH", body),
        idCtx(trade),
      );
    };

    expect((await step(ALICE, { kind: "accept" })).status).toBe(403); // the sender cannot accept
    expect((await step(BOB, { kind: "accept" })).status).toBe(200);
    expect((await step(BOB, { kind: "accept" })).status).toBe(409); // no longer pending
    const noTrack = await step(ALICE, { kind: "ship", trackingNo: " " });
    expect(noTrack.status).toBe(400);
    expect((await noTrack.json()).error).toMatch(/tracking number/);
    expect(
      (await step(ALICE, { kind: "ship", trackingNo: "SAMPLE123" })).status,
    ).toBe(200);
    expect((await step(ALICE, { kind: "receive" })).status).toBe(403); // the shipper cannot confirm delivery
    expect((await step(BOB, { kind: "receive" })).status).toBe(200);
    expect((await step(ALICE, { kind: "rate", rating: 5 })).status).toBe(200);
    const again = await step(ALICE, { kind: "rate", rating: 1 });
    expect(again.status).toBe(422); // rated once only
    expect((await again.json()).error).toMatch(/isn't allowed/);
    expect((await step(BOB, { kind: "refund" })).status).toBe(400);
    expect((await step(BOB, { kind: "cancel" })).status).toBe(409); // done cannot be cancelled
    const gone = await patchTrade(
      req("/x", "PATCH", { kind: "cancel" }),
      idCtx("not-a-uuid"),
    );
    expect(gone.status).toBe(404);
  });

  it("PATCH on a trade of two other fans changes nothing (409)", async () => {
    await arrange();
    const trade = (await (await send()).json()).id as string;
    asUser("u-cara");
    const res = await patchTrade(
      req(`/api/fan/trades/${trade}`, "PATCH", { kind: "cancel" }),
      idCtx(trade),
    );
    expect(res.status).toBe(409);
    expect(
      (
        await pg.query("select state from trade_requests where id = $1", [
          trade,
        ])
      ).rows,
    ).toEqual([{ state: "pending" }]);
  });
});

describe("GET /api/cron/match-trades", () => {
  const call = (auth?: string) =>
    cronGet(
      new Request("http://test.local/api/cron/match-trades", {
        headers: auth ? { authorization: auth } : undefined,
      }),
    );
  let saved: string | undefined;
  beforeEach(() => {
    saved = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-cron-secret-1234567890";
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = saved;
  });

  it("refuses a missing or wrong secret and a server with no secret", async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("test-cron-secret-1234567890")).status).toBe(401); // no "Bearer"
    delete process.env.CRON_SECRET;
    expect((await call("Bearer anything")).status).toBe(500);
    expect(
      (await pg.query("select 1 from trade_match_notices")).rows,
    ).toHaveLength(0);
  });

  it("records the new matches, notifies nobody (no channel) and records nothing the second time", async () => {
    await setSlots(pg, ALICE, [ID.pc1], [ID.pc2]);
    await setSlots(pg, BOB, [ID.pc2], [ID.pc1]);
    const first = await call("Bearer test-cron-secret-1234567890");
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ notified: 0, recorded: 2 });
    expect(
      await (await call("Bearer test-cron-secret-1234567890")).json(),
    ).toEqual({ notified: 0, recorded: 0 });
  });
});
