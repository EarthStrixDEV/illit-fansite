import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROUTES, type Access } from "./route-table";

const ROOT = process.cwd();
const API = path.join(ROOT, "app", "api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

const files = routeFiles(API).map((f) => ({
  key: path.relative(API, path.dirname(f)).split(path.sep).join("/"),
  file: f,
  source: readFileSync(f, "utf8"),
}));

/** The exported handlers of a route file with the text of each one (up to the next handler or the end). */
function handlers(source: string): { method: string; body: string }[] {
  const re = new RegExp(
    `^export (?:async function|function|const) (${METHODS.join("|")})\\b`,
    "gm",
  );
  const hits = [...source.matchAll(re)];
  return hits.map((m, i) => ({
    method: m[1],
    body: source.slice(m.index, hits[i + 1]?.index ?? source.length),
  }));
}

const GUARD: Record<Exclude<Access, "guest">, RegExp> = {
  editor: /checkRole\("editor"\)/,
  admin: /checkRole\("admin"\)/,
  cron: /requireCronSecret\(/,
  // fan: one of the signed-in gates, answered with 401 before any work
  fan: /fanApiUser\(|gateFan\(|getFanUser\(|getCurrentUser\(|sessionUserId\(/,
};

describe("route audit: every app/api route has an explicit access level", () => {
  it("finds the route files", () => {
    expect(files.length).toBeGreaterThan(60);
  });

  it("every route file is in the table", () => {
    const missing = files.map((f) => f.key).filter((k) => !(k in ROUTES));
    expect(
      missing,
      `Add these routes to tests/security/route-table.ts with an access level (and the guard in the handler): ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it("every table entry still has a route file", () => {
    const keys = new Set(files.map((f) => f.key));
    expect(Object.keys(ROUTES).filter((k) => !keys.has(k))).toEqual([]);
  });

  it("there are no server actions (they would need their own audit)", () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === ".next") continue;
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (
          /\.(ts|tsx)$/.test(name) &&
          /^["']use server["']/m.test(readFileSync(full, "utf8"))
        )
          found.push(path.relative(ROOT, full));
      }
    };
    for (const d of ["app", "lib", "components"]) walk(path.join(ROOT, d));
    expect(found).toEqual([]);
  });

  for (const f of files) {
    const rule = ROUTES[f.key];
    if (!rule) continue;
    it(`${f.key} (${rule.access}): every handler is guarded`, () => {
      const hs = handlers(f.source);
      expect(hs.length).toBeGreaterThan(0);
      if (rule.access === "guest") {
        expect(hs.map((h) => h.method).sort()).toEqual(
          [...(rule.methods ?? [])].sort(),
        );
        return;
      }
      for (const h of hs)
        expect(
          h.body,
          `${h.method} ${f.key} must call the ${rule.access} guard`,
        ).toMatch(GUARD[rule.access]);
    });
  }

  it("the auth handler rate limits credential attempts", () => {
    const src = files.find((f) => f.key === "auth/[...path]")?.source ?? "";
    expect(src).toContain("isAuthAttempt(");
    expect(src).toContain("enforce(");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Behaviour: call every guarded handler with no session (and with too small a role) and check the answer.

const world = vi.hoisted(() => ({
  role: null as null | "fan" | "editor" | "admin",
  dbCalls: 0,
}));

vi.mock("@/lib/neon-auth", () => ({
  getNeonAuth: () => ({
    getSession: async () => ({
      data: world.role
        ? {
            user: {
              id: "u-test",
              name: "T",
              email: "t@example.com",
              image: null,
            },
          }
        : null,
    }),
  }),
  authHandlers: () => ({}),
}));
vi.mock("@/lib/db/client", () => ({
  // Only the profile lookup in getCurrentUser() may reach the database before a handler says no.
  withUser: async (
    _id: string | null,
    fn: (db: unknown) => Promise<unknown>,
  ) => {
    world.dbCalls++;
    const profile = [
      {
        id: "u-test",
        displayName: "T",
        avatarUrl: null,
        role: world.role,
        isBanned: false,
      },
    ];
    return fn({
      select: () => ({ from: () => ({ where: async () => profile }) }),
    });
  },
  adminDb: () => {
    throw new Error("owner client reached before the guard said no");
  },
}));

const modules = import.meta.glob("/app/api/**/route.ts") as Record<
  string,
  () => Promise<
    Record<string, (req: Request, ctx: unknown) => Promise<Response>>
  >
>;

const UUID = "11111111-1111-4111-8111-111111111111";

function paramsFor(key: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of key.matchAll(/\[(?:\.\.\.)?(\w+)\]/g))
    out[m[1]] = m[1] === "year" ? "2026" : m[1] === "n" ? "0" : UUID;
  return out;
}

const guarded = files.filter(
  (f) => ROUTES[f.key] && ROUTES[f.key].access !== "guest",
);

async function call(
  key: string,
  method: string,
  headers: Record<string, string> = {},
) {
  const mod = await modules[`/app/api/${key}/route.ts`]();
  const hasBody = method !== "GET" && method !== "HEAD";
  const req = new Request(`http://localhost/api/${key}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: hasBody ? "{}" : undefined,
  });
  return mod[method](req, { params: Promise.resolve(paramsFor(key)) });
}

describe("route behaviour without the right session", () => {
  beforeEach(() => {
    world.role = null;
    world.dbCalls = 0;
    process.env.CRON_SECRET = "test-cron-secret";
    process.env.DATABASE_URL_APP = "postgres://test.invalid/test";
  });

  for (const f of guarded) {
    const { access } = ROUTES[f.key];
    for (const { method } of handlers(f.source)) {
      if (access === "cron") {
        it(`${method} ${f.key}: 401 without or with a wrong bearer secret, 500 when CRON_SECRET is unset`, async () => {
          expect((await call(f.key, method)).status).toBe(401);
          expect(
            (await call(f.key, method, { authorization: "Bearer nope" }))
              .status,
          ).toBe(401);
          delete process.env.CRON_SECRET;
          expect((await call(f.key, method)).status).toBe(500);
          expect(world.dbCalls).toBe(0);
        });
        continue;
      }

      it(`${method} ${f.key}: 401 when signed out`, async () => {
        const res = await call(f.key, method);
        expect(res.status).toBe(401);
        expect(world.dbCalls).toBe(0);
      });

      if (access === "editor" || access === "admin") {
        it(`${method} ${f.key}: 403 for a fan`, async () => {
          world.role = "fan";
          expect((await call(f.key, method)).status).toBe(403);
        });
      }
      if (access === "admin") {
        it(`${method} ${f.key}: 403 for an editor`, async () => {
          world.role = "editor";
          expect((await call(f.key, method)).status).toBe(403);
        });
      }
    }
  }
});
