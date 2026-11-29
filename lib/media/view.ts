import {
  needsAlt,
  type MediaItem,
  type MediaKind,
  type MediaLicense,
} from "./types";

export const KIND_LABEL: Record<MediaKind, string> = {
  photos: "Photos",
  covers: "Covers",
  graphics: "Graphics",
  models: "3D models",
};

export const LICENSE_LABEL: Record<MediaLicense, string> = {
  own: "Own work",
  licensed: "Licensed (proof on file)",
  press: "Press kit (permission on file)",
  todo: "Unknown · TODO",
};

export type MediaStatus = { label: string; tone: "ok" | "warn" | "bad" };

/** What the library shows on each tile: the first thing still missing, or Ready. */
export function mediaStatus(
  item: Pick<MediaItem, "alt" | "license"> & { kind?: MediaKind },
): MediaStatus {
  // A model is never shown as an image, so it needs no alt text.
  if (needsAlt(item.kind ?? "photos") && !item.alt?.trim())
    return { label: "Alt text missing", tone: "warn" };
  if (item.license === "todo") return { label: "License TODO", tone: "bad" };
  return { label: "Ready", tone: "ok" };
}

export type Orientation = "sq" | "wide" | "tall";

/** Orientation comes from the pixel size, so it is never stored. */
export function orientation(
  width: number | null,
  height: number | null,
): Orientation {
  if (!width || !height) return "sq";
  const ratio = width / height;
  if (ratio > 1.2) return "wide";
  if (ratio < 0.85) return "tall";
  return "sq";
}

/** Case-insensitive search over file name, alt text and credit, plus the type filter. */
export function filterMedia(
  items: MediaItem[],
  { q, kind }: { q: string; kind: MediaKind | "all" },
): MediaItem[] {
  const needle = q.trim().toLowerCase();
  return items.filter((item) => {
    if (kind !== "all" && item.kind !== kind) return false;
    if (!needle) return true;
    return [item.path, item.alt ?? "", item.credit].some((text) =>
      text.toLowerCase().includes(needle),
    );
  });
}

/** Pickers that show a file as an `<img>` (cover, avatar, hero) offer images only, never a .glb model. */
export function onlyImages(items: MediaItem[]): MediaItem[] {
  return items.filter((i) => i.mimeType.startsWith("image/"));
}

/** `media/hero-abc123.webp` becomes `hero-abc123.webp`. */
export function fileName(path: string): string {
  return path.split("/").pop() || path;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
