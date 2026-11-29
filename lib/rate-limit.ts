import { sql } from "drizzle-orm";
import { withUser, type Db } from "./db/client";

/**
 * Fixed-window rate limits kept in Postgres (`app.rate_limit_hit`, drizzle/0003_rate_limits.sql). No Redis.
 * A window is the first hit after the previous one ended; `max` hits fit in it, the next one is refused until it
 * ends. Fixed windows allow up to 2x `max` across a window edge: fine for abuse brakes, not for billing.
 */

/** Records one hit and answers true when it is allowed, false when `key` is over `max` in `windowSec`. */
export async function limit(
  db: Db,
  bucket: string,
  key: string,
  max: number,
  windowSec: number,
): Promise<boolean> {
  const { rows } = await db.execute<{ ok: boolean }>(
    sql`select app.rate_limit_hit(${bucket}, ${key}, ${max}::int, ${windowSec}::int) as ok`,
  );
  return rows[0]?.ok === true;
}

/**
 * The caller's address: the first hop of `x-forwarded-for`.
 *
 * Trust assumption: this is only reliable behind Vercel. Vercel's edge sets `x-forwarded-for` to the real client
 * address and drops any value the client sent, so the first hop cannot be spoofed there. On any other host (a plain
 * Node server, a proxy that appends instead of replacing) a client can send its own header and pick its own bucket.
 * With no header (local dev) every caller shares the key "unknown".
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** The bucket key: the user id when signed in (a shared IP must not throttle a whole venue), else the client IP. */
export function limitKey(request: Request, userId: string | null): string {
  return userId ? `u:${userId}` : `ip:${clientIp(request)}`;
}

/**
 * 429 with `Retry-After`. The wait is the window length, an upper bound: the real wait is whatever is left of the
 * window, which the counter does not report.
 */
export function tooManyRequests(retryAfterSec = 60): Response {
  return Response.json(
    { error: "Too many requests. Try again shortly.", code: "rate_limited" },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, Math.ceil(retryAfterSec))),
        "Cache-Control": "no-store",
      },
    },
  );
}

export type LimitRule = { bucket: string; max: number; windowSec: number };

/**
 * One-line guard for a route: `const denied = await enforce(request, userId, rule); if (denied) return denied;`
 * Counts in its own transaction, so the hit stays counted when the request itself later fails.
 *
 * Fails open: when the limiter cannot reach the database it logs and lets the request through, because a
 * limiter outage must not take sign-in or the game down (those calls need the database anyway and fail on their own).
 */
export async function enforce(
  request: Request,
  userId: string | null,
  rule: LimitRule,
): Promise<Response | null> {
  try {
    const allowed = await withUser(userId, (db) =>
      limit(
        db,
        rule.bucket,
        limitKey(request, userId),
        rule.max,
        rule.windowSec,
      ),
    );
    return allowed ? null : tooManyRequests(rule.windowSec);
  } catch (e) {
    console.error(
      "rate limit unavailable:",
      e instanceof Error ? e.message : "unknown error",
    );
    return null;
  }
}

/** The limits in one place. Counts are per user when signed in, else per IP. */
export const RULES = {
  /** Credential endpoints of the auth handler (sign-in, sign-up, password and OTP flows). */
  auth: { bucket: "auth", max: 20, windowSec: 600 },
  gameRound: { bucket: "game-round", max: 30, windowSec: 60 },
  gameScore: { bucket: "game-score", max: 20, windowSec: 60 },
  /** On top of the per-day SQL cap (DAILY_JOB_LIMIT). */
  noticeUpload: { bucket: "notice-upload", max: 5, windowSec: 60 },
  /** On top of the room's slow mode. */
  liveMessage: { bucket: "live-message", max: 20, windowSec: 60 },
} as const satisfies Record<string, LimitRule>;

/** First path segments of the Neon Auth (Better Auth) endpoints that take credentials or send mail/codes. */
const AUTH_ATTEMPT_SEGMENTS = new Set([
  "sign-in",
  "sign-up",
  "forget-password",
  "request-password-reset",
  "reset-password",
  "send-verification-email",
  "email-otp",
  "magic-link",
  "phone-number",
  "two-factor",
]);

/** True for a POST to /api/auth/<attempt endpoint>. Session reads, sign-out and OAuth callbacks are not counted. */
export function isAuthAttempt(method: string, path: string[]): boolean {
  return method === "POST" && AUTH_ATTEMPT_SEGMENTS.has(path[0] ?? "");
}
