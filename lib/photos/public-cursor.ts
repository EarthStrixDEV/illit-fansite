// Opaque keyset cursor for /api/photos. It holds the sort key of the last photo on a page plus the filters it was
// issued for, as base64url JSON. Decoding is strict: anything that is not exactly that shape (or was issued for other
// filters) is rejected, so the SQL only ever sees values it can trust.
import { z } from "zod";

/** The sort key of one photo: (sort_order, taken_on desc nulls last, created_at desc, id desc). */
export type CursorKey = {
  sortOrder: number;
  /** `YYYY-MM-DD` or null. */
  takenOn: string | null;
  /** UTC with microseconds, `2026-01-02T03:04:05.123456Z`: Postgres keeps microseconds, a JS Date would not. */
  createdAt: string;
  id: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isRealDate = (value: string) => {
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
const isRealInstant = (value: string) => !Number.isNaN(Date.parse(value));

const payload = z
  .object({
    v: z.literal(1),
    f: z.string().max(400),
    s: z.number().int().min(-2147483648).max(2147483647),
    t: z.string().regex(DATE).refine(isRealDate).nullable(),
    c: z.string().regex(INSTANT).refine(isRealInstant),
    i: z.string().regex(ID),
  })
  .strict();

/** The filters a cursor belongs to. A cursor from one filter never continues another list. */
export const cursorScope = (album: string | null, member: string | null) =>
  JSON.stringify([album, member]);

export function encodeCursor(key: CursorKey, scope: string): string {
  const body = {
    v: 1,
    f: scope,
    s: key.sortOrder,
    t: key.takenOn,
    c: key.createdAt,
    i: key.id,
  };
  return Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
}

/** The key inside `cursor`, or null when it is malformed, tampered with or was issued for other filters. */
export function decodeCursor(cursor: string, scope: string): CursorKey | null {
  if (cursor.length > 600 || !/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const parsed = payload.safeParse(json);
  if (!parsed.success || parsed.data.f !== scope) return null;
  const { s, t, c, i } = parsed.data;
  return { sortOrder: s, takenOn: t, createdAt: c, id: i.toLowerCase() };
}
