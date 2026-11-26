// Turns the database errors a member write can hit into messages for the editor.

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
    case "23505": // members.slug is the only unique column besides the id
      return {
        status: 409,
        error: "That slug is already used by another member.",
      };
    case "23514":
      return /source URL/i.test(err.message)
        ? {
            status: 409,
            error:
              "Every fact needs a source URL before this member can be published.",
          }
        : null;
    case "23503": // writing: a picked image is gone; deleting: other content still points here
      return /^insert or update/i.test(err.message)
        ? {
            status: 400,
            error: "The chosen image no longer exists. Pick another.",
          }
        : { status: 409, error: "Other content still uses this member." };
    default:
      return null;
  }
}

/** The 400 for a body that failed validation: `error` is the first problem, `issues` has them all. */
export function invalidBody(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Response {
  const first = error.issues[0];
  const where = first?.path.length ? `${first.path.join(".")}: ` : "";
  return Response.json(
    {
      error: first ? `${where}${first.message}` : "Invalid body",
      issues: error.issues,
    },
    { status: 400 },
  );
}
