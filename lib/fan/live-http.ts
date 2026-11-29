import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { isUuid } from "./live-core";
import { LiveError } from "./live-queries";

// Helpers shared by the /api/fan/live/[id]/* route handlers.

export type RouteCtx = { params: Promise<{ id: string }> };

export const noStore = { "Cache-Control": "no-store" } as const;

/** Signed-in user id, or null for guests. Missing or broken auth config must not take the public countdown down. */
export async function sessionUserId(): Promise<string | null> {
  try {
    return await getSessionUserId();
  } catch {
    return null;
  }
}

/** Guards every handler: the id is a uuid and a database is configured. Returns the room id or the error response. */
export async function roomIdOf(ctx: RouteCtx): Promise<string | NextResponse> {
  const { id } = await ctx.params;
  if (!isUuid(id))
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: noStore },
    );
  if (!process.env.DATABASE_URL_APP && process.env.NODE_ENV !== "production")
    return NextResponse.json(
      { error: "unavailable" },
      { status: 503, headers: noStore },
    );
  return id;
}

/**
 * POST-only CSRF guard: the request must be JSON (a cross-site HTML form cannot send that) and, when the browser sends
 * an Origin header, it must be this site.
 */
export function rejectForeignPost(req: Request): NextResponse | null {
  const type = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!type.startsWith("application/json"))
    return NextResponse.json({ error: "json_required" }, { status: 415 });
  const origin = req.headers.get("origin");
  if (origin) {
    let host: string | null = null;
    try {
      host = new URL(origin).host;
    } catch {
      /* malformed origin: refused below */
    }
    const own = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (host !== own)
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return null;
}

const STATUS = {
  slow_mode: 429,
  closed: 403,
  not_allowed: 403,
  sign_in: 401,
  not_found: 404,
} as const;

/** A LiveError as a JSON answer; anything else is logged (message only) and becomes a 500 with no details. */
export function failure(e: unknown): NextResponse {
  if (e instanceof LiveError) {
    return NextResponse.json(
      {
        error: e.kind,
        ...(e.slowModeSec !== undefined ? { slowModeSec: e.slowModeSec } : {}),
      },
      { status: STATUS[e.kind], headers: noStore },
    );
  }
  console.error(
    "fan live: unexpected error:",
    e instanceof Error ? e.message : "unknown",
  );
  return NextResponse.json(
    { error: "server_error" },
    { status: 500, headers: noStore },
  );
}
