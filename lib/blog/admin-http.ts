// Shared pieces of the admin Blog route handlers.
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

export type WriteFailure = { status: 400 | 403 | 404 | 409; error: string };

/** A friendly failure for a rule the database enforced, or null when the error is something else. */
export function writeFailure(e: unknown): WriteFailure | null {
  const err = pgError(e);
  if (!err) return null;
  switch (err.code) {
    case "23505": // posts.slug is the only unique column a save can hit (tags are de-duplicated first)
      return {
        status: 409,
        error: "That slug is already used by another post. Pick another.",
      };
    case "23503": // writing: the picked cover or member is gone
      return /^insert or update/i.test(err.message)
        ? {
            status: 400,
            error: "The chosen cover image or member no longer exists.",
          }
        : null;
    case "42501": // row-level security or app.review_ai_job: not an editor
      return {
        status: 403,
        error: "Only editors and admins can change blog posts.",
      };
    case "22023": // app.review_ai_job: the job is not in a state that can be reviewed
      return {
        status: 409,
        error: "This AI job can't be reviewed in its current state.",
      };
    case "P0002": // app.review_ai_job: no such job
      return { status: 404, error: "That AI job no longer exists." };
    default:
      return null;
  }
}

export const failureResponse = (f: WriteFailure) =>
  Response.json({ error: f.error }, { status: f.status });

export const notFound = () =>
  Response.json({ error: "Not found" }, { status: 404 });
