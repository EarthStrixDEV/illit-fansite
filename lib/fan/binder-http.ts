import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { tradeErrorMessage } from "./binder-logic";
import { fanErrorResponse, sqlState } from "./errors";

// Small helpers shared by the /api/fan/binder and /api/fan/trades routes. Every answer depends on the caller, so none
// of them may be cached.
const NO_STORE = { "Cache-Control": "no-store" };

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

export function fail(status: number, error: string, code?: string): Response {
  return Response.json({ error, code }, { status, headers: NO_STORE });
}

/** The signed-in, non-banned fan, or the response to send (401 guest, 403 banned, 503 when sign-in is unavailable). */
export async function fanApiUser(): Promise<
  { ok: true; user: CurrentUser } | { ok: false; response: Response }
> {
  let user: CurrentUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return {
      ok: false,
      response: fail(503, "Sign-in is not available right now", "unavailable"),
    };
  }
  if (!user)
    return {
      ok: false,
      response: fail(401, "Sign in to use your binder", "login_required"),
    };
  if (user.isBanned)
    return {
      ok: false,
      response: fail(403, "This account cannot use the binder", "not_allowed"),
    };
  return { ok: true, user };
}

/** A JSON request body, or null when it is missing or not JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/**
 * Answer for a database error raised inside a binder/trade write: the trade guard's 42501 / 23514 get the same friendly
 * text the UI shows, other fan errors use lib/fan/errors.ts, anything else is a 503 (the message is logged, never sent).
 */
export function writeFailure(what: string, e: unknown): Response {
  const state = sqlState(e);
  if (state === "42501")
    return fail(403, tradeErrorMessage(state), "not_allowed");
  if (state === "23514") return fail(422, tradeErrorMessage(state), "rule");
  const known = fanErrorResponse(e);
  if (known) return known;
  console.error(what, e instanceof Error ? e.message : "unknown error");
  return fail(503, "Not available right now. Try again.", "unavailable");
}
