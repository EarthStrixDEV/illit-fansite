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
import { signRound, verifyRound } from "@/lib/game/token";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BANNED,
  BOB,
  BROKEN,
  INACTIVE,
  SECRET,
  addScore,
  q,
  seedItems,
  seedProfiles,
  setSeason,
} from "./helpers";

// --- mocks: sign-in and the Neon connections are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | { id: string; role: "fan"; isBanned: boolean },
  pg: null as unknown,
  /** Every database call fails, like an unreachable Neon. */
  down: false,
  /** Runs when the owner client is asked for (the season read sits between the token check and the timing check). */
  onOwner: null as null | (() => void),
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => world.user,
  getSessionUserId: async () => world.user?.id ?? null,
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
      world.onOwner?.();
      return ownerDb(world.pg as PGlite);
    },
  };
});

import { POST as answer } from "@/app/api/game/answer/route";
import { GET as leaderboard } from "@/app/api/game/leaderboard/route";
import { GET as roundRoute } from "@/app/api/game/round/route";
import { POST as score } from "@/app/api/game/score/route";

// The round route reads the caller's IP for its rate limit, so it needs a request.
const round = () => roundRoute(new Request("http://localhost/api/game/round"));

let pg: PGlite;

beforeAll(async () => {
  process.env.GAME_TOKEN_SECRET = SECRET;
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec(
    "delete from game_scores; delete from site_settings; delete from rate_limits",
  );
  await seedItems(pg);
  world.user = { id: ALICE, role: "fan", isBanned: false };
  world.down = false;
  world.onOwner = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// --- helpers ---

const post = (url: string, body: unknown) =>
  new Request(`http://test.local${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const callScore = (body: unknown) => score(post("/api/game/score", body));
const callAnswer = (body: unknown) => answer(post("/api/game/answer", body));

const ITEMS = Array.from({ length: 10 }, (_, i) => q(i + 1));
const RID = "11111111-1111-4111-8111-111111111111";
const ago = (ms: number) => Date.now() - ms;
/** A round for `uid`, issued `age` ms ago. */
const token = (
  over: Partial<Parameters<typeof signRound>[0]> = {},
  age = 60_000,
) =>
  signRound(
    {
      rid: RID,
      uid: ALICE,
      season: "S1",
      items: ITEMS,
      iat: ago(age),
      ...over,
    },
    SECRET,
  );
const right = (n = 10) => Array<number>(n).fill(1);
const rowsIn = async () =>
  (
    await pg.query<{ user_id: string; score: number; round_id: string }>(
      "select user_id, score, round_id from game_scores",
    )
  ).rows;

// --- GET /api/game/round ---

describe("GET /api/game/round", () => {
  it("serves ten active questions and never the answers", async () => {
    const res = await round();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.clone().text();
    const body = await res.json();

    expect(body.status).toBe("ok");
    expect(body.season).toBe("S1");
    expect(body.questions).toHaveLength(10);
    const ids = body.questions.map((x: { id: string }) => x.id);
    expect(new Set(ids).size).toBe(10);
    for (const id of ids) {
      expect(id).not.toBe(INACTIVE);
      expect(id).not.toBe(BROKEN);
    }
    for (const question of body.questions)
      expect(Object.keys(question).sort()).toEqual([
        "choices",
        "id",
        "question",
      ]);
    // Nothing that gives the answer away, anywhere in the response.
    for (const secret of [
      "answerIndex",
      "correctIndex",
      "explanation",
      "Sample explanation",
      "sourceUrl",
      "example.test",
    ])
      expect(text).not.toContain(secret);
  });

  it("signs the questions, the order and the player into the token", async () => {
    const body = await (await round()).json();
    const verified = verifyRound(body.token, Date.now(), SECRET);
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.claims.items).toEqual(
      body.questions.map((x: { id: string }) => x.id),
    );
    expect(verified.claims.uid).toBe(ALICE);
    expect(verified.claims.season).toBe("S1");
    expect(body.signedIn).toBe(true);
  });

  it("issues a guest round with no player", async () => {
    world.user = null;
    const body = await (await round()).json();
    const verified = verifyRound(body.token, Date.now(), SECRET);
    expect(body.signedIn).toBe(false);
    expect(verified.ok && verified.claims.uid).toBeNull();
  });

  it("uses the current season", async () => {
    await setSeason(pg, "S2");
    const body = await (await round()).json();
    expect(body.season).toBe("S2");
  });

  it("gives every round its own id", async () => {
    const a = await (await round()).json();
    const b = await (await round()).json();
    const rid = (t: string) => {
      const v = verifyRound(t, Date.now(), SECRET);
      return v.ok ? v.claims.rid : null;
    };
    expect(rid(a.token)).not.toBe(rid(b.token));
  });

  it("plays with as few as three questions and says not_enough below that", async () => {
    await pg.exec(
      `delete from game_items where id not in ('${q(1)}','${q(2)}','${q(3)}')`,
    );
    expect((await (await round()).json()).questions).toHaveLength(3);

    await pg.exec(`delete from game_items where id = '${q(3)}'`);
    const res = await round();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "not_enough" });
  });

  it("is not_enough when there are no questions at all", async () => {
    await pg.exec("delete from game_items");
    expect(await (await round()).json()).toEqual({ status: "not_enough" });
  });

  it("answers 503 when the database is down", async () => {
    world.down = true;
    const res = await round();
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("unavailable");
  });
});

// --- POST /api/game/answer ---

describe("POST /api/game/answer", () => {
  it("reveals the right answer, explanation and source", async () => {
    const res = await callAnswer({ token: token(), index: 2, choice: 1 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      correct: true,
      correctIndex: 1,
      explanation: "Sample explanation 3.",
      sourceUrl: "https://example.test/source/3",
    });
  });

  it("marks a wrong, missing or out-of-range choice wrong", async () => {
    for (const choice of [0, 2, null, 7]) {
      const body = await (
        await callAnswer({ token: token(), index: 0, choice })
      ).json();
      expect(body.correct).toBe(false);
      expect(body.correctIndex).toBe(1);
    }
  });

  it("leaves out the explanation and source a question does not have", async () => {
    await pg.query("update game_items set payload = $2 where id = $1", [
      q(1),
      JSON.stringify({
        question: "Plain?",
        choices: ["A", "B"],
        answerIndex: 0,
      }),
    ]);
    expect(
      await (await callAnswer({ token: token(), index: 0, choice: 0 })).json(),
    ).toEqual({
      correct: true,
      correctIndex: 0,
      explanation: null,
      sourceUrl: null,
    });
  });

  it("works for a guest round", async () => {
    world.user = null;
    const res = await callAnswer({
      token: token({ uid: null }),
      index: 0,
      choice: 1,
    });
    expect(res.status).toBe(200);
  });

  it("rejects a bad body or an index outside the round with 400", async () => {
    for (const body of [
      "not json",
      {},
      { token: token(), index: -1, choice: 0 },
      { token: token(), index: 1.5, choice: 0 },
      { token: token(), index: 0, choice: "1" },
      { token: token(), index: 0 },
      { token: token(), index: 10, choice: 0 },
      { token: token(), index: 99, choice: 0 },
    ]) {
      const res = await callAnswer(body);
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe("bad_request");
    }
  });

  it("rejects a forged, foreign-secret or expired token with 401", async () => {
    const good = token();
    const [body] = good.split(".");
    const cases: [string, string][] = [
      ["garbage", "nope"],
      ["bad signature", `${body}.AAAA`],
      [
        "another secret",
        signRound(
          { rid: RID, uid: ALICE, season: "S1", items: ITEMS, iat: ago(5000) },
          "another-secret-another-secret-123456",
        ),
      ],
    ];
    for (const [, t] of cases) {
      const res = await callAnswer({ token: t, index: 0, choice: 1 });
      expect(res.status).toBe(401);
      expect((await res.json()).code).toBe("bad_token");
    }
    const old = await callAnswer({
      token: token({}, 31 * 60_000),
      index: 0,
      choice: 1,
    });
    expect(old.status).toBe(401);
    expect((await old.json()).code).toBe("expired");
  });

  it("says so when the question was withdrawn", async () => {
    await pg.exec(
      `update game_items set is_active = false where id = '${q(1)}'`,
    );
    const res = await callAnswer({ token: token(), index: 0, choice: 1 });
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("question_gone");
  });

  it("writes nothing", async () => {
    await callAnswer({ token: token(), index: 0, choice: 1 });
    expect(await rowsIn()).toEqual([]);
  });
});

// --- POST /api/game/score ---

describe("POST /api/game/score", () => {
  it("saves a finished round with the score the server worked out", async () => {
    const res = await callScore({
      token: token(),
      choices: [1, 1, 1, 0, 0, 1, 1, 1, 1, 1],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      score: 800,
      correct: 8,
      total: 10,
      best: 800,
    });
    expect(await rowsIn()).toEqual([
      { user_id: ALICE, score: 800, round_id: RID },
    ]);
  });

  it("ignores a score the browser claims", async () => {
    const res = await callScore({
      token: token(),
      choices: Array(10).fill(0),
      score: 99_999,
      correct: 10,
      userId: BOB,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ score: 0, correct: 0 });
    expect(await rowsIn()).toEqual([
      { user_id: ALICE, score: 0, round_id: RID },
    ]);
  });

  it("counts a missing or null choice as wrong", async () => {
    const body = await (
      await callScore({ token: token(), choices: [1, null, 1] })
    ).json();
    expect(body).toMatchObject({ score: 200, correct: 2, total: 10 });
  });

  it("stores a zero-score round", async () => {
    const res = await callScore({ token: token(), choices: [] });
    expect(res.status).toBe(200);
    expect((await rowsIn())[0].score).toBe(0);
  });

  it("returns the best score of the season", async () => {
    await callScore({ token: token({ rid: RID }), choices: right() });
    const second = await callScore({
      token: token({ rid: "22222222-2222-4222-8222-222222222222" }),
      choices: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
    });
    expect(await second.json()).toMatchObject({ score: 300, best: 1000 });
  });

  it("keeps the best of each season apart", async () => {
    await addScore(pg, { user: ALICE, score: 900, at: "2026-01-01T00:00:00Z" });
    await setSeason(pg, "S2");
    const res = await callScore({
      token: token({ season: "S2" }),
      choices: right(4),
    });
    expect(await res.json()).toMatchObject({ score: 400, best: 400 });
  });

  it("saves a round only once", async () => {
    const first = await callScore({ token: token(), choices: right() });
    expect(first.status).toBe(200);
    const again = await callScore({ token: token(), choices: right() });
    expect(again.status).toBe(409);
    expect((await again.json()).code).toBe("already_submitted");
    expect(await rowsIn()).toHaveLength(1);
  });

  it("answers a guest 401 login_required", async () => {
    world.user = null;
    const res = await callScore({ token: token({ uid: null }), choices: [] });
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("login_required");
    expect(await rowsIn()).toEqual([]);
  });

  it("refuses a banned user", async () => {
    world.user = { id: BANNED, role: "fan", isBanned: true };
    const res = await callScore({
      token: token({ uid: BANNED }),
      choices: right(),
    });
    expect(res.status).toBe(403);
    expect(await rowsIn()).toEqual([]);
  });

  it("rejects a bad body with 400", async () => {
    for (const body of [
      "not json",
      {},
      { token: token() },
      { token: token(), choices: "1,1" },
      { token: token(), choices: ["1"] },
      { token: token(), choices: [1.5] },
      { token: token(), choices: Array(51).fill(1) },
    ]) {
      const res = await callScore(body);
      expect(res.status).toBe(400);
    }
  });

  it("rejects a forged or expired token with 401", async () => {
    const [body] = token().split(".");
    for (const t of ["nope", `${body}.AAAA`]) {
      const res = await callScore({ token: t, choices: right() });
      expect(res.status).toBe(401);
      expect((await res.json()).code).toBe("bad_token");
    }
    const old = await callScore({
      token: token({}, 31 * 60_000),
      choices: right(),
    });
    expect(old.status).toBe(401);
    expect((await old.json()).code).toBe("expired");
  });

  it("refuses a round issued to someone else or to a guest", async () => {
    for (const uid of [BOB, null]) {
      const res = await callScore({ token: token({ uid }), choices: right() });
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("wrong_player");
    }
    expect(await rowsIn()).toEqual([]);
  });

  it("refuses a round from an earlier season", async () => {
    await setSeason(pg, "S2");
    const res = await callScore({ token: token(), choices: right() });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("season_changed");
    expect(await rowsIn()).toEqual([]);
  });

  it("refuses a round finished too fast", async () => {
    const res = await callScore({ token: token({}, 2_000), choices: right() });
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("too_fast");
    expect(await rowsIn()).toEqual([]);
  });

  it("refuses a round that ran out while it was being checked (too slow)", async () => {
    // The token is 29 minutes old when it is verified and 31 when the timing is checked.
    vi.useFakeTimers({ toFake: ["Date"] });
    const issued = Date.now();
    const t = token({ iat: issued });
    vi.setSystemTime(issued + 29 * 60_000);
    world.onOwner = () => vi.setSystemTime(issued + 31 * 60_000);
    const res = await callScore({ token: t, choices: right() });
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("too_slow");
    expect(await rowsIn()).toEqual([]);
  });

  it("leaves out a question that was withdrawn mid-round", async () => {
    await pg.exec(
      `update game_items set is_active = false where id = '${q(10)}'`,
    );
    const body = await (
      await callScore({ token: token(), choices: right() })
    ).json();
    expect(body).toMatchObject({ score: 900, correct: 9, total: 9 });
  });

  it("does not save a round whose questions are all gone", async () => {
    await pg.exec("update game_items set is_active = false");
    const res = await callScore({ token: token(), choices: right() });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("round_changed");
    expect(await rowsIn()).toEqual([]);
  });

  it("answers 503 when the database is down", async () => {
    world.down = true;
    const res = await callScore({ token: token(), choices: right() });
    expect(res.status).toBe(503);
  });
});

// --- a whole round: round -> answer -> score ---

describe("a full round", () => {
  it("plays through the routes and saves what the server graded", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const started = await (await round()).json();
    expect(started.status).toBe("ok");

    // Answer every question as the player would, from the server's verdicts.
    const choices: number[] = [];
    for (let i = 0; i < started.questions.length; i++) {
      const verdict = await (
        await callAnswer({ token: started.token, index: i, choice: 1 })
      ).json();
      choices.push(i % 2 === 0 ? verdict.correctIndex : 0);
    }
    vi.setSystemTime(Date.now() + 60_000);

    const res = await callScore({ token: started.token, choices });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      score: 500,
      correct: 5,
      total: 10,
      best: 500,
    });
  });
});

// --- GET /api/game/leaderboard ---

describe("GET /api/game/leaderboard", () => {
  const get = async () => {
    const res = await leaderboard();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    return res.json();
  };

  it("is empty when nobody has played", async () => {
    world.user = null;
    expect(await get()).toEqual({ season: "S1", rows: [], you: null });
  });

  it("lists each player once with their best score, highest first", async () => {
    await addScore(pg, { user: ALICE, score: 300, at: "2026-01-01T00:00:00Z" });
    await addScore(pg, { user: ALICE, score: 700, at: "2026-01-02T00:00:00Z" });
    await addScore(pg, { user: ALICE, score: 500, at: "2026-01-03T00:00:00Z" });
    await addScore(pg, { user: BOB, score: 600, at: "2026-01-01T00:00:00Z" });
    const body = await get();
    expect(body.rows).toEqual([
      { rank: 1, name: "Alice Sample", score: 700 },
      { rank: 2, name: "Bob Sample", score: 600 },
    ]);
    expect(body.you).toEqual({ rank: 1, best: 700 });
  });

  it("puts the earlier player first on a tie, by when the best was reached", async () => {
    await addScore(pg, { user: ALICE, score: 700, at: "2026-01-01T00:00:00Z" });
    await addScore(pg, { user: ALICE, score: 700, at: "2026-01-09T00:00:00Z" });
    await addScore(pg, { user: BOB, score: 700, at: "2026-01-05T00:00:00Z" });
    const body = await get();
    expect(body.rows.map((r: { name: string }) => r.name)).toEqual([
      "Alice Sample",
      "Bob Sample",
    ]);
    expect(body.rows.map((r: { rank: number }) => r.rank)).toEqual([1, 2]);

    await pg.exec("delete from game_scores");
    await addScore(pg, { user: ALICE, score: 700, at: "2026-01-06T00:00:00Z" });
    await addScore(pg, { user: BOB, score: 700, at: "2026-01-05T00:00:00Z" });
    expect((await get()).rows.map((r: { name: string }) => r.name)).toEqual([
      "Bob Sample",
      "Alice Sample",
    ]);
  });

  it("names a player without a name 'A GLLIT fan' and leaves out banned players", async () => {
    await addScore(pg, {
      user: "u-cara",
      score: 400,
      at: "2026-01-01T00:00:00Z",
    });
    await addScore(pg, {
      user: BANNED,
      score: 900,
      at: "2026-01-01T00:00:00Z",
    });
    const body = await get();
    expect(body.rows).toEqual([{ rank: 1, name: "A GLLIT fan", score: 400 }]);
  });

  it("shows only the current season", async () => {
    await addScore(pg, {
      user: ALICE,
      score: 900,
      at: "2026-01-01T00:00:00Z",
      season: "S1",
    });
    await addScore(pg, {
      user: BOB,
      score: 200,
      at: "2026-01-01T00:00:00Z",
      season: "S2",
    });
    await setSeason(pg, "S2");
    const body = await get();
    expect(body.season).toBe("S2");
    expect(body.rows).toEqual([{ rank: 1, name: "Bob Sample", score: 200 }]);
  });

  describe("with more than ten players", () => {
    beforeEach(async () => {
      for (let n = 1; n <= 12; n++) {
        await pg.query(
          "insert into profiles (id, display_name) values ($1, $2)",
          [`u-p${n}`, `Player ${n}`],
        );
        await addScore(pg, {
          user: `u-p${n}`,
          score: 1000 - n * 10,
          at: "2026-01-01T00:00:00Z",
        });
      }
    });
    afterEach(async () => {
      await pg.exec(
        "delete from game_scores; delete from profiles where id like 'u-p%'",
      );
    });

    it("returns ten rows", async () => {
      world.user = null;
      const body = await get();
      expect(body.rows).toHaveLength(10);
      expect(body.rows[0]).toEqual({ rank: 1, name: "Player 1", score: 990 });
      expect(body.rows[9].rank).toBe(10);
      expect(body.you).toBeNull();
    });

    it("tells a player outside the top ten their own rank", async () => {
      world.user = { id: "u-p12", role: "fan", isBanned: false };
      const body = await get();
      expect(body.rows).toHaveLength(10);
      expect(body.you).toEqual({ rank: 12, best: 880 });
    });

    it("tells a player inside the top ten their rank without a twelfth row", async () => {
      world.user = { id: "u-p3", role: "fan", isBanned: false };
      const body = await get();
      expect(body.rows).toHaveLength(10);
      expect(body.you).toEqual({ rank: 3, best: 970 });
    });
  });

  it("gives a signed-in player with no scores no rank", async () => {
    await addScore(pg, { user: BOB, score: 100, at: "2026-01-01T00:00:00Z" });
    expect((await get()).you).toBeNull();
  });

  it("answers 503 when the database is down", async () => {
    world.down = true;
    expect((await leaderboard()).status).toBe(503);
  });
});
