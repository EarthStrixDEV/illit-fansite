// GET /api/blog: search, tag filter and load-more for the blog list. The handler takes the database runner as an
// argument, so tests drive it on PGlite as `site_app`; the route file passes `withUser(null, ...)`.
import { z } from "zod";
import type { ReadDb } from "../members/public-queries";
import { InvalidCursorError, loadBlogPage } from "./public-queries";
import { BLOG_API_MAX_LIMIT, BLOG_MAX_QUERY, cleanQuery } from "./public-view";
import { BLOG_PAGE_SIZE } from "./types";

export type RunAsGuest = <T>(fn: (db: ReadDb) => Promise<T>) => Promise<T>;

const slug = z
  .string()
  .max(120)
  .regex(/^[a-z0-9][a-z0-9-]*$/);

const query = z.object({
  cursor: z.string().max(700).optional(),
  tag: slug.optional(),
  exclude: slug.optional(),
  q: z
    .string()
    .max(BLOG_MAX_QUERY * 4)
    .optional(),
  limit: z.coerce.number().int().min(1).optional(),
});

const bad = (error: string) => Response.json({ error }, { status: 400 });

/**
 * `?cursor=&tag=&q=&exclude=&limit=` -> `{ items, nextCursor }`. `tag` and `exclude` are slugs, `q` is search text
 * (cut to 80 characters); `limit` is capped at 24 (default 12). A malformed, tampered or foreign cursor is a 400.
 * Reads as a guest, so RLS applies.
 */
export async function handleBlogGet(
  request: Request,
  run: RunAsGuest,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  // An empty value (`?tag=`) means "not set".
  const get = (name: string) => params.get(name) || undefined;
  const parsed = query.safeParse({
    cursor: get("cursor"),
    tag: get("tag"),
    exclude: get("exclude"),
    q: get("q"),
    limit: get("limit"),
  });
  if (!parsed.success) return bad("Invalid query");
  const { cursor, tag, exclude, q, limit } = parsed.data;

  try {
    const page = await run((db) =>
      loadBlogPage(db, {
        tag: tag ?? null,
        q: cleanQuery(q),
        exclude: exclude ?? null,
        cursor: cursor ?? null,
        limit: Math.min(limit ?? BLOG_PAGE_SIZE, BLOG_API_MAX_LIMIT),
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
