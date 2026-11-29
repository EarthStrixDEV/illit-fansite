// Shared pieces of the admin Fan Club route handlers.
import type { Write } from "./admin-queries";

export const notFound = () =>
  Response.json({ error: "Not found" }, { status: 404 });

export const badRequest = (error: string) =>
  Response.json({ error }, { status: 400 });

export const conflict = (error: string) =>
  Response.json({ error }, { status: 409 });

/** The response for a query result: the value on success, otherwise 404 / 400 / 409 with a message. */
export function reply<T>(result: Write<T>, okStatus = 200): Response {
  switch (result.status) {
    case "ok":
      return Response.json(result.value, { status: okStatus });
    case "not_found":
      return notFound();
    case "invalid":
      return badRequest(result.error);
    case "conflict":
      return conflict(result.error);
  }
}

type PgErrorLike = { code?: unknown; message?: unknown; constraint?: unknown };

/** The first Postgres error (a 5-character SQLSTATE `code`) in `e` or its `cause` chain. */
function pgError(
  e: unknown,
): { code: string; message: string; constraint: string } | null {
  let cur: unknown = e;
  for (let depth = 0; depth < 5 && cur && typeof cur === "object"; depth++) {
    const { code, message, constraint } = cur as PgErrorLike;
    if (typeof code === "string" && code.length === 5)
      return {
        code,
        message: typeof message === "string" ? message : "",
        constraint: typeof constraint === "string" ? constraint : "",
      };
    cur = (cur as { cause?: unknown }).cause;
  }
  return null;
}

/**
 * A friendly response for a rule the database enforced, or null for any other error. The queries check most rules
 * first, so this only catches races (two editors saving the same slug) and the rules only the database knows.
 */
export function fanWriteFailure(e: unknown): Response | null {
  const err = pgError(e);
  if (!err) return null;
  const text = `${err.constraint} ${err.message}`;
  switch (err.code) {
    case "23505":
      if (/slug/i.test(text))
        return conflict("That slug is already used by another item.");
      if (/countdown_id|live_rooms/i.test(text))
        return conflict("This countdown already has a live room.");
      return conflict(
        "That card already exists for this album, member and version.",
      );
    case "23503":
      return /^(insert or update)/i.test(err.message)
        ? badRequest(
            "A chosen album, member, countdown or file no longer exists. Reload and pick again.",
          )
        : conflict(
            "Fans already use this (their trades or collections). Set it to Draft instead of deleting it.",
          );
    case "23514":
      return badRequest("The database rejected one of the values.");
    default:
      return null;
  }
}

/** Runs a write handler and turns a database rule violation into a 400/409 instead of a 500. */
export async function guarded(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    const failure = fanWriteFailure(e);
    if (failure) return failure;
    throw e;
  }
}
