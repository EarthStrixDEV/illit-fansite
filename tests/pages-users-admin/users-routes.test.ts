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
import type { AdminUser, AdminUserList } from "@/lib/users/admin-view";
import { createMigratedDb } from "../db/helpers";
import { ADMIN, ADMIN2, EDITOR, FAN, seedUsers } from "./helpers";

// --- mocks: sign-in, the cache and the Neon connection are replaced; routes, queries and the database are real ---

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
    withUser: (id: string | null, fn: (db: never) => Promise<unknown>) =>
      withUserOn(world.pg as PGlite, id, fn),
  };
});

// --- routes under test ---

import { GET as list } from "@/app/api/admin/users/route";
import { PATCH as patch } from "@/app/api/admin/users/[id]/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("delete from activity_log; delete from profiles");
  await seedUsers(pg);
  world.user = { id: ADMIN, role: "admin", isBanned: false };
});

// --- helpers ---

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const get = (query = "") =>
  list(new Request(`http://test/api/admin/users${query}`));
const json = (body: unknown) =>
  new Request("http://test/api/admin/users/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const row = async (id: string) =>
  (
    await pg.query<{ role: string; is_banned: boolean }>(
      "select role, is_banned from profiles where id = $1",
      [id],
    )
  ).rows[0];

describe("who may call", () => {
  const calls: [string, () => Promise<Response>][] = [
    ["GET list", () => get()],
    ["PATCH role", () => patch(json({ role: "admin" }), ctx(FAN))],
    ["PATCH ban", () => patch(json({ banned: true }), ctx(FAN))],
  ];

  it.each(calls)("%s answers 401 to a guest", async (_n, call) => {
    world.user = null;
    expect((await call()).status).toBe(401);
    expect(await row(FAN)).toEqual({ role: "fan", is_banned: false });
  });

  it.each(calls)("%s answers 403 to an editor and a fan", async (_n, call) => {
    for (const user of [
      { id: EDITOR, role: "editor" as const, isBanned: false },
      { id: FAN, role: "fan" as const, isBanned: false },
    ]) {
      world.user = user;
      expect((await call()).status).toBe(403);
    }
    expect(await row(FAN)).toEqual({ role: "fan", is_banned: false });
  });

  it("answers 403 to a banned admin", async () => {
    world.user = { id: ADMIN, role: "admin", isBanned: true };
    expect((await get()).status).toBe(403);
  });
});

describe("GET /api/admin/users", () => {
  it("lists users newest first with the cap", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = (await res.json()) as AdminUserList;
    expect(body.items.map((u) => u.id)).toEqual([ADMIN2, FAN, EDITOR, ADMIN]);
    expect(body).toMatchObject({ truncated: false, limit: 200 });
    expect(body.items[0]).toEqual({
      id: ADMIN2,
      displayName: null,
      role: "admin",
      isBanned: false,
      createdAt: "2026-04-01T00:00:00.000Z",
    });
  });

  it("searches by name or id", async () => {
    const byName = (await (await get("?q=fran")).json()) as AdminUserList;
    expect(byName.items.map((u) => u.id)).toEqual([FAN]);
    const byId = (await (await get("?q=u-editor")).json()) as AdminUserList;
    expect(byId.items.map((u) => u.id)).toEqual([EDITOR]);
    const none = (await (await get("?q=zzz")).json()) as AdminUserList;
    expect(none.items).toEqual([]);
  });

  it("answers 400 for a search that is too long", async () => {
    const res = await get(`?q=${"a".repeat(101)}`);
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/admin/users/[id]", () => {
  it("changes a role and returns the user", async () => {
    const res = await patch(json({ role: "editor" }), ctx(FAN));
    expect(res.status).toBe(200);
    expect((await res.json()) as AdminUser).toMatchObject({
      id: FAN,
      role: "editor",
      isBanned: false,
    });
    expect((await row(FAN)).role).toBe("editor");
  });

  it("bans and unbans", async () => {
    const banned = await patch(json({ banned: true }), ctx(FAN));
    expect(banned.status).toBe(200);
    expect(((await banned.json()) as AdminUser).isBanned).toBe(true);
    expect((await row(FAN)).is_banned).toBe(true);

    const unbanned = await patch(json({ banned: false }), ctx(FAN));
    expect(unbanned.status).toBe(200);
    expect((await row(FAN)).is_banned).toBe(false);
  });

  it("answers 400 unless exactly one valid change is sent", async () => {
    const bad = [
      {},
      { role: "owner" },
      { banned: "yes" },
      { role: "editor", banned: true },
      { role: "editor", displayName: "x" },
    ];
    for (const body of bad)
      expect(
        (await patch(json(body), ctx(FAN))).status,
        JSON.stringify(body),
      ).toBe(400);
    const notJson = await patch(
      new Request("http://test", { method: "PATCH", body: "{" }),
      ctx(FAN),
    );
    expect(notJson.status).toBe(400);
    expect(await row(FAN)).toEqual({ role: "fan", is_banned: false });
  });

  it("answers 404 for an unknown user", async () => {
    expect((await patch(json({ role: "fan" }), ctx("nobody"))).status).toBe(
      404,
    );
    expect((await patch(json({ banned: true }), ctx("nobody"))).status).toBe(
      404,
    );
  });

  it("answers 409 with the database message when it would leave no active admin", async () => {
    await pg.exec(`update profiles set role = 'editor' where id = '${ADMIN2}'`);

    const demote = await patch(json({ role: "fan" }), ctx(ADMIN));
    expect(demote.status).toBe(409);
    expect((await demote.json()).error).toBe(
      "The last admin cannot be demoted or banned",
    );
    const ban = await patch(json({ banned: true }), ctx(ADMIN));
    expect(ban.status).toBe(409);
    expect(await row(ADMIN)).toEqual({ role: "admin", is_banned: false });
  });

  it("allows promoting someone and then demoting the first admin", async () => {
    expect((await patch(json({ role: "editor" }), ctx(ADMIN2))).status).toBe(
      200,
    );
    // ADMIN is the last admin now.
    expect((await patch(json({ role: "editor" }), ctx(ADMIN))).status).toBe(
      409,
    );
    expect((await patch(json({ role: "admin" }), ctx(EDITOR))).status).toBe(
      200,
    );
    expect((await patch(json({ role: "editor" }), ctx(ADMIN))).status).toBe(
      200,
    );
  });
});
