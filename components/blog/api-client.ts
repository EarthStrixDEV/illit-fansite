import type { BlogFetcher, BlogPage } from "@/lib/blog/public-types";

/** The board's default loader: GET /api/blog with the same filters, cursor and limit. */
export const fetchBlogFromApi: BlogFetcher = async ({
  tag,
  q,
  exclude,
  cursor,
  limit,
}) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (tag) params.set("tag", tag);
  if (q) params.set("q", q);
  if (exclude) params.set("exclude", exclude);
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(`/api/blog?${params}`);
  if (!res.ok) throw new Error(`Blog request failed (${res.status})`);
  const body = (await res.json()) as Partial<BlogPage>;
  if (!Array.isArray(body.items)) throw new Error("Unexpected blog response");
  return { items: body.items, nextCursor: body.nextCursor ?? null };
};
