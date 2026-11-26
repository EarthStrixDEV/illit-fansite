// Shared pieces of the admin Releases route handlers.
import { musicTags, TAG } from "@/lib/cache";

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
    case "23505":
      if (/albums_slug/.test(err.message))
        return {
          status: 409,
          error: "That slug is already used by another release.",
        };
      return null;
    case "23503": // writing: a picked image or member is gone
      return /^insert or update/i.test(err.message)
        ? {
            status: 400,
            error:
              "The chosen cover image or a selected member no longer exists. Reload and try again.",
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

/** A release shows on /music and the home page, and member pages list the tracks they sing on. */
export const releaseTags = () => [...musicTags(), TAG.members];
