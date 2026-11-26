// Pure helpers for the public /photo page (safe to import in client components): URL state, era sections, the
// per-layout cell classes, shuffle, lightbox neighbours and the labels the page shows.
import { formatDate } from "../members/public-view";
import { eraGradient } from "../music/public-view";
import { orientation, type Orientation } from "../media/view";
import { ALBUM_TYPE_LABEL } from "../music/types";
import type { PhotoFilterAlbum, PhotoFilters, PhotoItem } from "./public-types";
import {
  isPhotoLayout,
  PHOTO_KIND_LABEL,
  PHOTO_LAYOUT_LABEL,
  type PhotoLayout,
} from "./types";

/** Photos per request in the endless layout. */
export const ENDLESS_PAGE_SIZE = 12;
/** The most photos one /api/photos request returns. */
export const API_MAX_LIMIT = 24;
/** How many photos the server renders up front in the layouts that show everything at once. */
export const ALL_LAYOUTS_FIRST_LIMIT = 240;

/** Photos per request while a layout that shows everything fills up. */
export const pageSizeFor = (layout: PhotoLayout) =>
  layout === "endless" ? ENDLESS_PAGE_SIZE : API_MAX_LIMIT;

// ---------- URL state ----------

export type PhotoView = {
  layout: PhotoLayout;
  /** Era slug or null for all eras. */
  album: string | null;
  /** Member slug or null for all members. */
  member: string | null;
};

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * The view a URL asks for. A layout that is not one of the five falls back to the site's default, and an era or
 * member that has no photos is ignored, so a stale link still shows the page.
 */
export function viewFromParams(
  params: RawParams,
  filters: Pick<PhotoFilters, "albums" | "members">,
  defaultLayout: PhotoLayout,
): PhotoView {
  const layout = first(params.layout);
  const album = first(params.album);
  const member = first(params.member);
  return {
    layout: isPhotoLayout(layout) ? layout : defaultLayout,
    album: filters.albums.some((a) => a.slug === album) ? album : null,
    member: filters.members.some((m) => m.slug === member) ? member : null,
  };
}

/** The query string for a view. The default layout and "all" filters are left out to keep links short. */
export function viewToSearch(view: PhotoView, defaultLayout: PhotoLayout) {
  const search = new URLSearchParams();
  if (view.layout !== defaultLayout) search.set("layout", view.layout);
  if (view.album) search.set("album", view.album);
  if (view.member) search.set("member", view.member);
  const text = search.toString();
  return text ? `?${text}` : "";
}

// ---------- Eras ----------

/** `2026-07-22` -> `Jul 2026`. */
export function monthYear(iso: string | null): string | null {
  const full = formatDate(iso);
  return full ? full.replace(/ \d+,/, "") : null;
}

export const albumTitleGradient = (
  album: Pick<PhotoFilterAlbum, "themeFrom" | "themeTo"> | null,
) => eraGradient(album?.themeFrom, album?.themeTo);

export type PhotoSection = {
  /** The album slug, or `other` for photos with no era. */
  key: string;
  album: PhotoFilterAlbum | null;
  items: PhotoItem[];
};

/**
 * Groups photos by era. Sections follow the order of `albums` (newest first); photos keep their incoming order.
 * Photos with no era, or an era the filter list does not know, go into one last section.
 */
export function groupByAlbum(
  items: PhotoItem[],
  albums: PhotoFilterAlbum[],
): PhotoSection[] {
  const bySlug = new Map<string, PhotoItem[]>();
  const other: PhotoItem[] = [];
  const known = new Set(albums.map((a) => a.slug));
  for (const item of items) {
    if (item.albumSlug && known.has(item.albumSlug)) {
      const list = bySlug.get(item.albumSlug) ?? [];
      list.push(item);
      bySlug.set(item.albumSlug, list);
    } else other.push(item);
  }
  const sections: PhotoSection[] = albums.flatMap((album) => {
    const list = bySlug.get(album.slug);
    return list ? [{ key: album.slug, album, items: list }] : [];
  });
  if (other.length > 0)
    sections.push({ key: "other", album: null, items: other });
  return sections;
}

/** "Single album · Jul 2026" for a section header; either half may be missing. */
export function sectionKicker(album: PhotoFilterAlbum | null): string {
  if (!album) return "Not tied to a release";
  return [ALBUM_TYPE_LABEL[album.albumType], monthYear(album.releaseDate)]
    .filter(Boolean)
    .join(" · ");
}

// ---------- Filter options and counts ----------

/** The photo count when the filters alone say it, or null (a member in an era needs the photos themselves). */
export function knownTotal(
  filters: PhotoFilters,
  view: Pick<PhotoView, "album" | "member">,
): number | null {
  if (view.album && view.member) return null;
  if (view.album)
    return filters.albums.find((a) => a.slug === view.album)?.count ?? null;
  if (view.member)
    return filters.members.find((m) => m.slug === view.member)?.count ?? null;
  return filters.total;
}

/** The era count when the filters alone say it, or null. */
export function knownEras(
  filters: PhotoFilters,
  view: Pick<PhotoView, "album" | "member">,
): number | null {
  if (view.album) return 1;
  return view.member ? null : filters.albums.length;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** "12 photos · 6 eras · Mosaic", the text of the live region. */
export function summaryLine(
  photos: number,
  eras: number,
  layout: PhotoLayout,
): string {
  return `${plural(photos, "photo", "photos")} · ${plural(eras, "era", "eras")} · ${PHOTO_LAYOUT_LABEL[layout]}`;
}

// ---------- Cells ----------

/** The accessible name of a photo: its alt text, else its caption, else "Photo N". */
export function photoLabel(item: PhotoItem, position: number): string {
  return item.alt?.trim() || item.caption?.trim() || `Photo ${position}`;
}

export function kindLabel(item: Pick<PhotoItem, "kind">): string | null {
  return item.kind ? PHOTO_KIND_LABEL[item.kind] : null;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");

// The artboards' size rhythm: a big photo now and then among mid and small ones.
const TIERS = [
  "big",
  "small",
  "mid",
  "mid",
  "small",
  "mid",
  "big",
  "small",
  "mid",
  "small",
  "mid",
] as const;

// Mosaic cell classes (see styles/components.css): s1 3x3, s2 3x2, s3 2x2, s4 1x2, s5 2x1, s6 1x1, s7 2x3.
const SPAN: Record<(typeof TIERS)[number], Record<Orientation, string>> = {
  big: { sq: "s1", wide: "s2", tall: "s7" },
  mid: { sq: "s3", wide: "s5", tall: "s4" },
  small: { sq: "s6", wide: "s6", tall: "s6" },
};

// Masonry aspect classes: a1 3/4, a2 4/5, a3 1/1, a4 16/10, a5 2/3.
const TALL_ASPECT = ["a1", "a5", "a2"];
const ROTATION = [-4, 3, -2, 5, -3, 2, -5, 4, -1];

export type CellStyle = { className: string; rotation: string | null };

/**
 * The layout classes of the photo at `index` (its position in its section, or in the endless feed).
 * Mosaic and masonry shapes follow the photo's own orientation, which comes from its pixel size and is never stored.
 */
export function cellStyle(
  layout: PhotoLayout,
  item: Pick<PhotoItem, "width" | "height">,
  index: number,
): CellStyle {
  const shape = orientation(item.width, item.height);
  switch (layout) {
    case "mosaic":
    case "endless":
      return {
        className: SPAN[TIERS[index % TIERS.length]][shape],
        rotation: null,
      };
    case "masonry":
      return {
        className:
          shape === "tall"
            ? TALL_ASPECT[index % TALL_ASPECT.length]
            : shape === "wide"
              ? "a4"
              : "a3",
        rotation: null,
      };
    case "collage":
      return {
        className: "",
        rotation: `${ROTATION[index % ROTATION.length]}deg`,
      };
    case "grid":
      return { className: "", rotation: null };
  }
}

// ---------- Shuffle and lightbox ----------

/** A shuffled copy (Fisher-Yates). `random` returns a number in [0, 1), so tests can inject a fixed sequence. */
export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Previous and next positions in a list of `count` photos, wrapping around at both ends. */
export function lightboxNeighbours(
  count: number,
  index: number,
): { prev: number; next: number } {
  if (count <= 0) return { prev: 0, next: 0 };
  return { prev: (index - 1 + count) % count, next: (index + 1) % count };
}
