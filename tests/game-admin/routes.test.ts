import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  createQuestion,
  listQuestions,
  type GameDb,
} from "@/lib/game/admin-queries";
import { MAX_QUESTIONS, type AdminQuestion } from "@/lib/game/admin-view";
import { createMigratedDb } from "../db/helpers";
import {
  ADMIN,
  EDITOR,
  FAN,
  insertItem,
  sample,
  seedProfiles,
  withUserOn,
} from "./helpers";

// --- mocks: sign-in and the Neon connection are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "admin" | "editor" | "fan";
    isBanned: boolean;
  },
  pg: null as unknown,
}));

vi.mock("@/lib/auth", async () => {
  const { hasRole } = await import("@/lib/roles");
  // Same contract as lib/auth.ts checkRole.
  return {
    checkRole: async (min: "admin" | "editor") => {
      const u = world.user;
      if (!u)
        return {
          ok: false,
          response: Response.json({ error: "Unauthorized" }, { status: 401 }),
        };
      if (!hasRole(u, min))
        return {
          ok: false,
          response: Response.json({ error: "Forbidden" }, { status: 403 }),
        };
      return { ok: true, user: u };
    },
  };
});

vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: (id: string | null, fn: (db: GameDb) => Promise<unknown>) =>
      withUserOn(world.pg as PGlite, id, fn),
  };
});

// --- routes under test ---

import { GET as list, POST as create } from "@/app/api/admin/game/items/route";
import {
  DELETE as remove,
  GET as detail,
  PATCH as patch,
} from "@/app/api/admin/game/items/[id]/route";
import { POST as reorder } from "@/app/api/admin/game/items/reorder/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate game_items");
  world.user = { id: EDITOR, role: "editor", isBanned: false };
});

// --- helpers ---

const MISSING = "00000000-0000-4000-8000-000000000000";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) =>
  new Request("http://test.local/api/admin/game/items", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const post = (payload: unknown, isActive?: boolean) =>
  create(
    json("POST", isActive === undefined ? { payload } : { payload, isActive }),
  );
const created = async (payload = sample(), isActive = false) =>
  (await (await post(payload, isActive)).json()) as AdminQuestion;
const rowCount = async (kind = "quiz") =>
  (
    await pg.query<{ n: number }>(
      "select count(*)::int n from game_items where kind = $1",
      [kind],
    )
  ).rows[0].n;
const stored = async (id: string) =>
  (
    await pg.query<{
      payload: unknown;
      is_active: boolean;
      sort_order: number;
    }>("select payload, is_active, sort_order from game_items where id = $1", [
      id,
    ])
  ).rows[0];

describe("who may use the API", () => {
  it("refuses a fan with 403 and a guest with 401 on every route, and changes nothing", async () => {
    const id = await insertItem(pg, sample());
    for (const user of [
      { id: FAN, role: "fan" as const, isBanned: false },
      null,
    ]) {
      world.user = user;
      const status = user ? 403 : 401;
      const responses = await Promise.all([
        list(),
        create(json("POST", { payload: sample() })),
        detail(new Request("http://test.local"), ctx(id)),
        patch(json("PATCH", { isActive: true }), ctx(id)),
        remove(new Request("http://test.local"), ctx(id)),
        reorder(json("POST", { ids: [id] })),
      ]);
      expect(responses.map((r) => r.status)).toEqual(Array(6).fill(status));
    }
    expect(await rowCount()).toBe(1);
    expect((await stored(id)).is_active).toBe(false);
  });

  it("lets an editor and an admin in", async () => {
    expect((await list()).status).toBe(200);
    world.user = { id: ADMIN, role: "admin", isBanned: false };
    expect((await post(sample())).status).toBe(201);
  });
});

describe("row level security (the layer under the routes)", () => {
  it("lets a fan and a guest read only active questions, and refuses their writes", async () => {
    await insertItem(pg, sample({ question: "Live one" }), { isActive: true });
    await insertItem(pg, sample({ question: "Hidden one" }), {
      isActive: false,
      sortOrder: 1,
    });

    for (const user of [FAN, null]) {
      const seen = await withUserOn(pg, user, listQuestions);
      expect(seen.map((s) => s.isActive)).toEqual([true]);
      await expect(
        withUserOn(pg, user, (db) =>
          createQuestion(db, { payload: sample(), isActive: false }),
        ),
      ).rejects.toThrow();
    }
    expect(await rowCount()).toBe(2);
    expect(await withUserOn(pg, EDITOR, listQuestions)).toHaveLength(2);
  });
});

describe("list", () => {
  it("returns every question in play order, inactive ones included", async () => {
    await insertItem(pg, sample({ question: "Second" }), { sortOrder: 1 });
    await insertItem(pg, sample({ question: "First" }), {
      sortOrder: 0,
      isActive: true,
    });
    const { items } = (await (await list()).json()) as {
      items: AdminQuestion[];
    };
    expect(items.map((i) => !i.broken && i.quiz.question)).toEqual([
      "First",
      "Second",
    ]);
    expect(items.map((i) => i.isActive)).toEqual([true, false]);
  });

  it("lists a stored row that fails the quiz schema as broken, without failing the screen", async () => {
    const good = await insertItem(pg, sample(), { sortOrder: 0 });
    await insertItem(
      pg,
      {
        question: "Index is out of range",
        choices: ["A", "B"],
        answerIndex: 5,
      },
      {
        sortOrder: 1,
        isActive: true,
      },
    );
    await insertItem(pg, "not even an object", { sortOrder: 2 });
    await insertItem(pg, [], { sortOrder: 3 });

    const res = await list();
    expect(res.status).toBe(200);
    const { items } = (await res.json()) as { items: AdminQuestion[] };
    expect(items.map((i) => i.broken)).toEqual([false, true, true, true]);
    expect(items[0].id).toBe(good);
    const bad = items[1];
    expect(bad.broken && bad.raw).toMatchObject({ answerIndex: 5 });
    expect(bad.isActive).toBe(true);
  });

  it("does not list other kinds of game item", async () => {
    await insertItem(pg, { anything: true }, { kind: "memory" });
    await insertItem(pg, sample());
    const { items } = (await (await list()).json()) as {
      items: AdminQuestion[];
    };
    expect(items).toHaveLength(1);
  });
});

describe("create", () => {
  it("saves an inactive question at the end, trimmed, with blanks left out", async () => {
    await insertItem(pg, sample(), { sortOrder: 4 });
    const res = await post({
      question: "  Sample?  ",
      choices: [" One ", "Two "],
      answerIndex: 1,
      explanation: "   ",
      sourceUrl: "",
    });
    expect(res.status).toBe(201);
    const q = (await res.json()) as AdminQuestion;
    expect(q).toMatchObject({ isActive: false, sortOrder: 5, broken: false });
    expect(await stored(q.id)).toMatchObject({
      payload: { question: "Sample?", choices: ["One", "Two"], answerIndex: 1 },
      is_active: false,
    });
    // "" must not be stored as an explanation or a source.
    expect(Object.keys((await stored(q.id)).payload as object).sort()).toEqual([
      "answerIndex",
      "choices",
      "question",
    ]);
  });

  it("saves an active question that has a source", async () => {
    const res = await post(sample(), true);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ isActive: true });
  });

  it("refuses an active question without a source (400) and saves nothing", async () => {
    const { sourceUrl, ...noSource } = sample();
    void sourceUrl;
    for (const payload of [noSource, { ...noSource, sourceUrl: "  " }]) {
      const res = await post(payload, true);
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/source/i);
      expect(body.issues[0].path).toEqual(["payload", "sourceUrl"]);
    }
    expect(await rowCount()).toBe(0);
  });

  it("saves a question without a source as inactive", async () => {
    const { sourceUrl, ...noSource } = sample();
    void sourceUrl;
    expect((await post(noSource)).status).toBe(201);
  });

  it.each([
    ["an answer index past the choices", { answerIndex: 3 }],
    ["a negative answer index", { answerIndex: -1 }],
    ["duplicate choices", { choices: ["Green", "Purple", "Green"] }],
    [
      "duplicate choices that differ only by case",
      { choices: ["Green", "green"] },
    ],
    ["more than four choices", { choices: ["A", "B", "C", "D", "E"] }],
    ["a single choice", { choices: ["A"], answerIndex: 0 }],
    ["a blank choice", { choices: ["A", "  "] }],
    ["a choice over 80 characters", { choices: ["A", "x".repeat(81)] }],
    ["a blank question", { question: "  " }],
    ["a question over 200 characters", { question: "x".repeat(201) }],
    ["an explanation over 300 characters", { explanation: "x".repeat(301) }],
    ["a source that is not a link", { sourceUrl: "not a url" }],
    ["a javascript: source", { sourceUrl: "javascript:alert(1)" }],
    ["an ftp source", { sourceUrl: "ftp://example.com/file" }],
  ])("refuses %s with 400 and saves nothing", async (_name, over) => {
    const res = await post(sample(over));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeTruthy();
    expect(await rowCount()).toBe(0);
  });

  it("refuses a body that is not JSON or has no payload", async () => {
    expect(
      (
        await create(
          new Request("http://test.local", { method: "POST", body: "{nope" }),
        )
      ).status,
    ).toBe(400);
    expect((await create(json("POST", {}))).status).toBe(400);
    expect(
      (await create(json("POST", { payload: sample(), isActive: "yes" })))
        .status,
    ).toBe(400);
  });

  it(`holds at most ${MAX_QUESTIONS} questions, counting inactive and broken ones but not other kinds`, async () => {
    await pg.exec(`
      insert into game_items (kind, payload, is_active, sort_order)
      select 'quiz', '{"broken":true}'::jsonb, false, g from generate_series(0, ${MAX_QUESTIONS - 2}) g;
    `);
    await insertItem(pg, { anything: true }, { kind: "memory" });
    expect(await rowCount()).toBe(MAX_QUESTIONS - 1);

    // 199 questions: one more fits.
    expect((await post(sample())).status).toBe(201);
    expect(await rowCount()).toBe(MAX_QUESTIONS);

    // 200 questions: full.
    const res = await post(sample());
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/at most 200/);
    expect(await rowCount()).toBe(MAX_QUESTIONS);
  });
});

describe("update", () => {
  it("replaces the whole payload and keeps the active flag", async () => {
    const { id } = await created(sample(), true);
    const res = await patch(
      json("PATCH", {
        payload: sample({ question: "Changed?", choices: ["X", "Y"] }),
      }),
      ctx(id),
    );
    expect(res.status).toBe(200);
    expect(await stored(id)).toMatchObject({
      payload: { question: "Changed?", choices: ["X", "Y"] },
      is_active: true,
    });
  });

  it("switches a question with a source on and off", async () => {
    const { id } = await created();
    expect(
      (await patch(json("PATCH", { isActive: true }), ctx(id))).status,
    ).toBe(200);
    expect((await stored(id)).is_active).toBe(true);
    expect(
      (await patch(json("PATCH", { isActive: false }), ctx(id))).status,
    ).toBe(200);
    expect((await stored(id)).is_active).toBe(false);
  });

  it("refuses a PATCH that activates a question that has no source", async () => {
    const { sourceUrl, ...noSource } = sample();
    void sourceUrl;
    const { id } = await created(noSource as ReturnType<typeof sample>);
    const res = await patch(json("PATCH", { isActive: true }), ctx(id));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/source/i);
    expect((await stored(id)).is_active).toBe(false);
  });

  it("refuses a PATCH that activates and sends a payload without a source", async () => {
    const { id } = await created();
    const { sourceUrl, ...noSource } = sample();
    void sourceUrl;
    const res = await patch(
      json("PATCH", { payload: noSource, isActive: true }),
      ctx(id),
    );
    expect(res.status).toBe(400);
    expect((await stored(id)).is_active).toBe(false);
  });

  it("refuses a PATCH that removes the source of an active question, and leaves it as it was", async () => {
    const { id } = await created(sample(), true);
    const { sourceUrl, ...noSource } = sample();
    void sourceUrl;
    const res = await patch(json("PATCH", { payload: noSource }), ctx(id));
    expect(res.status).toBe(400);
    expect(await stored(id)).toMatchObject({
      payload: { sourceUrl: "https://example.com/colors" },
      is_active: true,
    });
    // Taking it off the game first makes the same edit fine.
    await patch(json("PATCH", { isActive: false }), ctx(id));
    expect(
      (await patch(json("PATCH", { payload: noSource }), ctx(id))).status,
    ).toBe(200);
  });

  it("refuses an invalid payload", async () => {
    const { id } = await created();
    const res = await patch(
      json("PATCH", { payload: sample({ answerIndex: 9 }) }),
      ctx(id),
    );
    expect(res.status).toBe(400);
    expect(await stored(id)).toMatchObject({
      payload: { answerIndex: 0 },
    });
  });

  it("refuses an empty PATCH and an unknown or malformed id", async () => {
    const { id } = await created();
    expect((await patch(json("PATCH", {}), ctx(id))).status).toBe(400);
    expect(
      (await patch(json("PATCH", { isActive: false }), ctx(MISSING))).status,
    ).toBe(404);
    expect(
      (await patch(json("PATCH", { isActive: false }), ctx("nope"))).status,
    ).toBe(404);
  });

  it("lets a broken question be deactivated or repaired, but not activated as it is", async () => {
    const id = await insertItem(
      pg,
      {
        question: "Broken",
        choices: ["A", "B"],
        answerIndex: 4,
        sourceUrl: "https://example.com/a",
      },
      { isActive: true },
    );
    // Changing only the flag on a broken row: deactivating is fine.
    expect(
      (await patch(json("PATCH", { isActive: false }), ctx(id))).status,
    ).toBe(200);
    // Activating it while it is still broken is not.
    const res = await patch(json("PATCH", { isActive: true }), ctx(id));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/broken/i);
    // Repair it, then it can be active.
    const fixed = await patch(
      json("PATCH", {
        payload: {
          question: "Fixed",
          choices: ["A", "B"],
          answerIndex: 1,
          sourceUrl: "https://example.com/a",
        },
        isActive: true,
      }),
      ctx(id),
    );
    expect(fixed.status).toBe(200);
    expect(await fixed.json()).toMatchObject({ broken: false, isActive: true });
  });

  it("does not touch another kind of game item", async () => {
    const id = await insertItem(pg, { anything: true }, { kind: "memory" });
    expect(
      (await patch(json("PATCH", { isActive: false }), ctx(id))).status,
    ).toBe(404);
  });
});

describe("delete", () => {
  it("deletes any question, once", async () => {
    const live = await created(sample(), true);
    const brokenId = await insertItem(pg, { nope: 1 });
    for (const id of [live.id, brokenId]) {
      const res = await remove(new Request("http://test.local"), ctx(id));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ deleted: true });
      expect(
        (await remove(new Request("http://test.local"), ctx(id))).status,
      ).toBe(404);
    }
    expect(await rowCount()).toBe(0);
  });

  it("does not delete another kind of game item", async () => {
    const id = await insertItem(pg, { anything: true }, { kind: "memory" });
    expect(
      (await remove(new Request("http://test.local"), ctx(id))).status,
    ).toBe(404);
    expect(await rowCount("memory")).toBe(1);
  });
});

describe("reorder", () => {
  it("sets the play order for the whole list", async () => {
    const a = (await created()).id;
    const b = (await created()).id;
    const c = (await created()).id;
    const res = await reorder(json("POST", { ids: [c, a, b] }));
    expect(res.status).toBe(200);
    const { items } = (await (await list()).json()) as {
      items: AdminQuestion[];
    };
    expect(items.map((i) => i.id)).toEqual([c, a, b]);
    expect(items.map((i) => i.sortOrder)).toEqual([0, 1, 2]);
  });

  it("refuses a stale list (409) and changes nothing", async () => {
    const a = (await created()).id;
    const b = (await created()).id;
    const other = await insertItem(pg, { anything: true }, { kind: "memory" });
    for (const ids of [[a], [a, b, MISSING], [b, a, other]]) {
      const res = await reorder(json("POST", { ids }));
      expect(res.status).toBe(409);
    }
    expect((await stored(a)).sort_order).toBe(0);
    expect((await stored(b)).sort_order).toBe(1);
    expect((await stored(other)).sort_order).toBe(0);
  });

  it("refuses duplicate ids, malformed ids and an empty list with 400", async () => {
    const a = (await created()).id;
    for (const ids of [[a, a], ["nope"], []])
      expect((await reorder(json("POST", { ids }))).status).toBe(400);
  });
});
