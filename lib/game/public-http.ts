import type { GameErrorCode } from "./public-types";

/** Every /api/game answer depends on the caller and the clock, so none of them may be cached. */
const NO_STORE = { "Cache-Control": "no-store" };

export function ok(data: unknown): Response {
  return Response.json(data, { headers: NO_STORE });
}

export function fail(
  status: number,
  code: GameErrorCode,
  error: string,
): Response {
  return Response.json({ error, code }, { status, headers: NO_STORE });
}

/** A JSON request body, or null when it is missing or not JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Logs the failure's message only: a request here carries a round token that must not reach the logs. */
export function logFailure(what: string, error: unknown): void {
  console.error(what, error instanceof Error ? error.message : "unknown error");
}
