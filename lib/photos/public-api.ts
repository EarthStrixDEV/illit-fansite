// GET /api/photos: the endless layout's next pages. The handler takes the database runner as an argument, so tests
// drive it on PGlite as `site_app`; the route file passes `withUser(null, ...)`.
import { z } from "zod";
import type { ReadDb } from "../members/public-queries";
import { InvalidCursorError, loadPhotosPage } from "./public-queries";
import { API_MAX_LIMIT, ENDLESS_PAGE_SIZE } from "./public-view";

export type RunAsGuest = <T>(fn: (db: ReadDb) => Promise<T>) => Promise<T>;

const slug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9][a-z0-9_-]*$/);

const query = z.object({
  cursor: z.string().max(600).optional(),
  album: slug.optional(),
  member: slug.optional(),
  limit: z.coerce.number().int().min(1).optional(),
});

const bad = (error: string) => Response.json({ error }, { status: 400 });

/**
 * `?cursor=&album=&member=&limit=` -> `{ items, nextCursor }`. `album` and `member` are slugs; `limit` is capped at 24
 * (default 12). A malformed, tampered or foreign cursor is a 400. Reads as a guest, so RLS applies.
 */
export async function handlePhotosGet(
  request: Request,
  run: RunAsGuest,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  // An empty value (`?album=`) means "not set".
  const get = (name: string) => params.get(name) || undefined;
  const parsed = query.safeParse({
    cursor: get("cursor"),
    album: get("album"),
    member: get("member"),
    limit: get("limit"),
  });
  if (!parsed.success) return bad("Invalid query");
  const { cursor, album, member, limit } = parsed.data;

  try {
    const page = await run((db) =>
      loadPhotosPage(db, {
        album: album ?? null,
        member: member ?? null,
        cursor: cursor ?? null,
        limit: Math.min(limit ?? ENDLESS_PAGE_SIZE, API_MAX_LIMIT),
      }),
    );
    return Response.json(page, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (e) {
    if (e instanceof InvalidCursorError) return bad("Invalid cursor");
    throw e;
  }
}
