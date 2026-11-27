import { timingSafeEqual } from "node:crypto";

/**
 * Guard for every `/api/cron/*` route. Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}`.
 * Returns a Response to send back when the call must not run, or null when it may.
 * A server with no CRON_SECRET refuses everything (500) rather than leaving the routes open.
 */
export function requireCronSecret(request: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "CRON_SECRET is not set" }, { status: 500 });
  }
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  const ok =
    given.length === expected.length && timingSafeEqual(given, expected);
  return ok ? null : Response.json({ error: "Unauthorized" }, { status: 401 });
}
