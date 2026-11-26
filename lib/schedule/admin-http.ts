// Shared pieces of the admin Schedule route handlers.
type PgErrorLike = { code?: unknown; message?: unknown };

/** The first Postgres error (a 5-character SQLSTATE `code`) in `e` or its `cause` chain. */
function pgError(e: unknown): { code: string; message: string } | null {
  let cur: unknown = e;
  for (let depth = 0; depth < 5 && cur && typeof cur === "object"; depth++) {
    const { code, message } = cur as PgErrorLike;
    if (typeof code === "string" && code.length === 5)
      return { code, message: typeof message === "string" ? message : "" };
    cur = (cur as { cause?: unknown }).cause;
  }
  return null;
}

export type WriteFailure = { status: 400 | 409; error: string };

/** A friendly failure for a rule the database enforced, or null when the error is something else. */
export function writeFailure(e: unknown): WriteFailure | null {
  const err = pgError(e);
  if (!err) return null;
  switch (err.code) {
    case "23514":
      return /published_event_has_source/.test(err.message)
        ? {
            status: 409,
            error: "Add an official source link before publishing this event.",
          }
        : null;
    case "23503": // writing: the picked poster is gone
      return /^insert or update/i.test(err.message)
        ? {
            status: 400,
            error: "The chosen poster no longer exists. Pick another.",
          }
        : null;
    default:
      return null;
  }
}

export const failureResponse = (f: WriteFailure) =>
  Response.json({ error: f.error }, { status: f.status });

export const notFound = () =>
  Response.json({ error: "Not found" }, { status: 404 });
