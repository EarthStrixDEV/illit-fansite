import { beforeEach, describe, expect, it, vi } from "vitest";

// Sign-in, the database and Neon Auth are replaced; the routes and lib/rate-limit.ts are real.
const world = vi.hoisted(() => ({
  /** What the limiter's SQL answers: true = allowed. */
  allowed: true,
  /** Every database call fails, like an unreachable Neon. */
  down: false,
  user: null as null | { id: string; role: "fan"; isBanned: boolean },
  executed: [] as unknown[][],
  authCalls: [] as string[],
}));

vi.mock("@/lib/db/client", () => ({
  withUser: async (
    _id: string | null,
    fn: (db: unknown) => Promise<unknown>,
  ) => {
    if (world.down) throw new Error("db down: secret-detail");
    return fn({
      execute: async (q: { queryChunks?: unknown[] }) => {
        world.executed.push(q.queryChunks ?? []);
        return { rows: [{ ok: world.allowed }] };
      },
    });
  },
  adminDb: () => {
    throw new Error("owner client must not be reached");
  },
}));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => world.user,
  getSessionUserId: async () => world.user?.id ?? null,
}));
vi.mock("@/lib/neon-auth", () => ({
  authHandlers: () => {
    const h = (m: string) => async () => {
      world.authCalls.push(m);
      return new Response("upstream", { status: 200 });
    };
    return {
      GET: h("GET"),
      POST: h("POST"),
      PUT: h("PUT"),
      DELETE: h("DELETE"),
      PATCH: h("PATCH"),
    };
  },
}));

import {
  POST as authPost,
  GET as authGet,
} from "@/app/api/auth/[...path]/route";
import { POST as messages } from "@/app/api/fan/live/[id]/messages/route";
import { POST as notice } from "@/app/api/fan/notice/route";
import { GET as round } from "@/app/api/game/round/route";
import { POST as score } from "@/app/api/game/score/route";
import {
  clientIp,
  enforce,
  isAuthAttempt,
  limitKey,
  RULES,
  tooManyRequests,
} from "@/lib/rate-limit";

const ROOM = "22222222-2222-4222-8222-222222222222";
const req = (headers: Record<string, string> = {}, init: RequestInit = {}) =>
  new Request("http://localhost/api/x", { method: "POST", headers, ...init });

beforeEach(() => {
  world.allowed = true;
  world.down = false;
  world.user = { id: "u-fan", role: "fan", isBanned: false };
  world.executed = [];
  world.authCalls = [];
  process.env.DATABASE_URL_APP = "postgres://test.invalid/test";
});

describe("helpers", () => {
  it("takes the first hop of x-forwarded-for", () => {
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIp(req({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(req())).toBe("unknown");
  });

  it("keys by user id when signed in, else by IP", () => {
    const r = req({ "x-forwarded-for": "203.0.113.7" });
    expect(limitKey(r, "u1")).toBe("u:u1");
    expect(limitKey(r, null)).toBe("ip:203.0.113.7");
  });

  it("builds a 429 with Retry-After and no caching", async () => {
    const res = tooManyRequests(60);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect((await res.json()).code).toBe("rate_limited");
  });

  it("only credential POSTs of the auth handler count", () => {
    expect(isAuthAttempt("POST", ["sign-in", "email"])).toBe(true);
    expect(isAuthAttempt("POST", ["sign-up", "email"])).toBe(true);
    expect(isAuthAttempt("POST", ["forget-password"])).toBe(true);
    expect(isAuthAttempt("GET", ["sign-in", "social"])).toBe(false);
    expect(isAuthAttempt("GET", ["get-session"])).toBe(false);
    expect(isAuthAttempt("POST", ["sign-out"])).toBe(false);
    expect(isAuthAttempt("GET", ["callback", "google"])).toBe(false);
  });

  it("enforce: null when allowed, 429 when over, and fails open when the database is down", async () => {
    expect(await enforce(req(), "u1", RULES.gameScore)).toBeNull();
    world.allowed = false;
    expect((await enforce(req(), "u1", RULES.gameScore))?.status).toBe(429);
    world.down = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await enforce(req(), "u1", RULES.gameScore)).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("429 from the guarded routes", () => {
  it("POST /api/game/score", async () => {
    world.allowed = false;
    const res = await score(
      req({ "content-type": "application/json" }, { body: "{}" }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
  });

  it("GET /api/game/round, for a guest too", async () => {
    world.user = null;
    world.allowed = false;
    const res = await round(
      req({ "x-forwarded-for": "203.0.113.7" }, { method: "GET" }),
    );
    expect(res.status).toBe(429);
  });

  it("POST /api/fan/live/[id]/messages", async () => {
    world.allowed = false;
    const res = await messages(
      req(
        { "content-type": "application/json" },
        { body: JSON.stringify({ body: "hi" }) },
      ),
      { params: Promise.resolve({ id: ROOM }) },
    );
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe("rate_limited");
  });

  it("POST /api/fan/notice (burst limit, before any upload work)", async () => {
    world.allowed = false;
    const res = await notice(req());
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
  });

  it("POST /api/auth/sign-in/email is limited per IP and never reaches Neon Auth", async () => {
    world.allowed = false;
    const res = await authPost(req({ "x-forwarded-for": "203.0.113.7" }), {
      params: Promise.resolve({ path: ["sign-in", "email"] }),
    });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("600");
    expect(world.authCalls).toEqual([]);
  });

  it("auth: allowed attempts and uncounted calls go through to Neon Auth untouched", async () => {
    const ok = await authPost(req(), {
      params: Promise.resolve({ path: ["sign-in", "email"] }),
    });
    expect(ok.status).toBe(200);
    world.allowed = false; // would refuse if it were counted
    const session = await authGet(req({}, { method: "GET" }), {
      params: Promise.resolve({ path: ["get-session"] }),
    });
    expect(session.status).toBe(200);
    expect(world.authCalls).toEqual(["POST", "GET"]);
  });

  it("auth: a limiter outage does not take sign-in down", async () => {
    world.down = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await authPost(req(), {
      params: Promise.resolve({ path: ["sign-up", "email"] }),
    });
    expect(res.status).toBe(200);
    log.mockRestore();
  });
});
