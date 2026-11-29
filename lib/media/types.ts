import { MODEL_MIME } from "../city/types";

/** 'models' are .glb files for the Mini City. */
export const MEDIA_KINDS = ["photos", "covers", "graphics", "models"] as const;
export const MEDIA_LICENSES = ["own", "licensed", "press", "todo"] as const;

export type MediaKind = (typeof MEDIA_KINDS)[number];
export type MediaLicense = (typeof MEDIA_LICENSES)[number];

/** A .glb is stored with kind 'models'; every image has one of the other kinds. */
export const isModelMime = (mimeType: string) => mimeType === MODEL_MIME;

/** Whether `kind` fits a stored file of this mime type. */
export const kindMatchesMime = (kind: MediaKind, mimeType: string) =>
  (kind === "models") === isModelMime(mimeType);

/** Images are shown as an `<img>` and need alt text; a model is never shown as an image. */
export const needsAlt = (kind: MediaKind) => kind !== "models";

/** A `media` row as the admin API returns it (JSON-safe), plus the fields the Media screen derives from it. */
export type MediaItem = {
  id: string;
  /** Vercel Blob pathname. */
  path: string;
  url: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  credit: string;
  kind: MediaKind;
  license: MediaLicense;
  sourceUrl: string | null;
  uploadedBy: string | null;
  /** ISO 8601. */
  createdAt: string;
  /** How many places use this file. Zero means it is safe to delete. */
  usageCount: number;
  /** Alt text is missing (images only) or the license is still 'todo' (the file stays hidden on the live site). */
  needsAttention: boolean;
};

export type MediaEntity =
  "member" | "album" | "photo" | "post" | "event" | "hero_slide" | "city_spot";

/** One place a media file is used. `href` is the admin section for that entity (detail pages do not exist yet). */
export type MediaUsage = {
  entity: MediaEntity;
  id: string;
  label: string;
  href: string;
};

export type MediaListResult = {
  items: MediaItem[];
  /** Files in the whole library (ignores `q` and `kind`) with alt missing or license 'todo'. */
  needAttention: number;
};

/** GET /api/admin/media/[id] */
export type MediaDetail = MediaItem & { usage: MediaUsage[] };
