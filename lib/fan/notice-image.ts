// Server only (it reads image bytes): do not import it from a client component.
import { imageSize } from "image-size";
import { MAX_IMAGE_BYTES } from "./notice-core";

export type NoticeImage = {
  ext: "png" | "jpg" | "webp";
  mime: "image/png" | "image/jpeg" | "image/webp";
  width: number | null;
  height: number | null;
};

const TYPES = {
  png: { ext: "png", mime: "image/png" },
  jpg: { ext: "jpg", mime: "image/jpeg" },
  webp: { ext: "webp", mime: "image/webp" },
} as const;

/**
 * What the bytes really are: a png, jpg or webp of at most 8 MB, else null. The declared content type and the file
 * name are never trusted (and SVG, which can carry script, is not accepted).
 */
export function sniffNoticeImage(bytes: Uint8Array): NoticeImage | null {
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return null;
  try {
    const size = imageSize(bytes);
    const type = TYPES[size.type as keyof typeof TYPES];
    if (!type) return null;
    return { ...type, width: size.width ?? null, height: size.height ?? null };
  } catch {
    return null; // not an image we can read
  }
}
