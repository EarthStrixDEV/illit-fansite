// Plain, JSON-safe data for the public /photo page and /api/photos. No Date objects: the cached read stores JSON.
import type { AlbumType } from "../music/types";
import type { PhotoKind } from "./types";

/** One licensed photo with the credit that must be shown next to it. */
export type PhotoItem = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  /** The media alt text, trimmed; null when none was written. */
  alt: string | null;
  caption: string | null;
  credit: string;
  /** http(s) link to where the image came from, or null. */
  sourceUrl: string | null;
  kind: PhotoKind | null;
  /** `YYYY-MM-DD` or null. */
  takenOn: string | null;
  /** Slug of the published era (album) it belongs to, or null. */
  albumSlug: string | null;
  /** Slugs of the published members in it, in member order. */
  memberSlugs: string[];
};

/** The /api/photos response. `nextCursor` is null on the last page. */
export type PhotosPage = { items: PhotoItem[]; nextCursor: string | null };

export type PhotoFilterMember = {
  slug: string;
  stageName: string;
  /** Always a valid `#rrggbb`. */
  colorHex: string;
  /** Visible photos this member is in. */
  count: number;
};

export type PhotoFilterAlbum = {
  slug: string;
  title: string;
  albumType: AlbumType;
  releaseDate: string | null;
  /** Valid `#rrggbb` or null. */
  themeFrom: string | null;
  themeTo: string | null;
  /** Visible photos in this era. */
  count: number;
};

/** What the filter bar offers: published members and eras that have visible photos, and the overall count. */
export type PhotoFilters = {
  members: PhotoFilterMember[];
  albums: PhotoFilterAlbum[];
  total: number;
};

export type PhotoQuery = {
  album: string | null;
  member: string | null;
  cursor: string | null;
  limit: number;
};

/** How the board loads more photos. The site uses /api/photos; the dev preview passes a sample loader. */
export type PhotoFetcher = (query: PhotoQuery) => Promise<PhotosPage>;
