// Opaque keyset cursor for /api/blog. It holds the sort key of the last post on a page plus the filters it was issued
// for, as base64url JSON. Decoding is strict: anything that is not exactly that shape (or was issued for other
// filters) is rejected, so the SQL only ever sees values it can trust.
import { z } from "zod";

/** The sort key of one post: (published_at desc, id desc). */
export type BlogCursorKey = {
  /** UTC with microseconds, `2026-01-02T03:04:05.123456Z`: Postgres keeps microseconds, a JS Date would not. */
  publishedAt: string;
  id: string;
};

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const payload = z
  .object({
    v: z.literal(1),
    f: z.string().max(400),
    p: z
      .string()
      .regex(INSTANT)
      .refine((value) => !Number.isNaN(Date.parse(value))),
    i: z.string().regex(ID),
  })
  .strict();

/** The filters a cursor belongs to. A cursor from one filter never continues another list. */
export const cursorScope = (tag: string | null, q: string | null) =>
  JSON.stringify([tag, q]);

export function encodeCursor(key: BlogCursorKey, scope: string): string {
  const body = { v: 1, f: scope, p: key.publishedAt, i: key.id };
  return Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
}

/** The key inside `cursor`, or null when it is malformed, tampered with or was issued for other filters. */
export function decodeCursor(
  cursor: string,
  scope: string,
): BlogCursorKey | null {
  if (cursor.length > 700 || !/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const parsed = payload.safeParse(json);
  if (!parsed.success || parsed.data.f !== scope) return null;
  return { publishedAt: parsed.data.p, id: parsed.data.i.toLowerCase() };
}
