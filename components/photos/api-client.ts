import type { PhotoFetcher, PhotosPage } from "@/lib/photos/public-types";

/** The board's default loader: GET /api/photos with the same filters, cursor and limit. */
export const fetchPhotosFromApi: PhotoFetcher = async ({
  album,
  member,
  cursor,
  limit,
}) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (album) params.set("album", album);
  if (member) params.set("member", member);
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(`/api/photos?${params}`);
  if (!res.ok) throw new Error(`Photos request failed (${res.status})`);
  const body = (await res.json()) as Partial<PhotosPage>;
  if (!Array.isArray(body.items)) throw new Error("Unexpected photos response");
  return { items: body.items, nextCursor: body.nextCursor ?? null };
};
