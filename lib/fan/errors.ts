/**
 * Postgres errors the Fan Club SQL raises on purpose (drizzle/0002_fan.sql), as an HTTP answer.
 * Anything else is not ours to explain: `fanError` returns null and the route should respond 500.
 */
export type FanError = {
  status: 401 | 403 | 409 | 422 | 429;
  code:
    | "login_required"
    | "not_allowed"
    | "slow_mode"
    | "stream_cap"
    | "room_closed"
    | "rule"
    | "conflict";
  message: string;
};

const BY_SQLSTATE: Record<string, FanError> = {
  "28000": { status: 401, code: "login_required", message: "Sign in first" },
  "42501": { status: 403, code: "not_allowed", message: "Not allowed" },
  H2H01: {
    status: 429,
    code: "slow_mode",
    message: "Slow mode: wait a moment",
  },
  H2H02: { status: 429, code: "stream_cap", message: "Daily limit reached" },
  H2H03: { status: 409, code: "room_closed", message: "The room is not open" },
  "23514": { status: 422, code: "rule", message: "That is not allowed here" },
  "23505": { status: 409, code: "conflict", message: "Already exists" },
};

/** The SQLSTATE of a driver error, looking through `cause` (drizzle wraps the driver's error). */
export function sqlState(e: unknown): string | null {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    const code = (cur as { code?: unknown }).code;
    if (typeof code === "string" && code.length === 5) return code;
    cur = (cur as { cause?: unknown }).cause;
  }
  return null;
}

export function fanError(e: unknown): FanError | null {
  const state = sqlState(e);
  return state ? (BY_SQLSTATE[state] ?? null) : null;
}

/** JSON response for a known fan error, else null. */
export function fanErrorResponse(e: unknown): Response | null {
  const known = fanError(e);
  return known
    ? Response.json(
        { error: known.message, code: known.code },
        { status: known.status },
      )
    : null;
}
