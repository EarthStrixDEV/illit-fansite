// Vercel Blob storage and image validation for the media library.
import { del, put } from "@vercel/blob";
import { imageSize } from "image-size";
import type { StoredFile } from "./queries";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// The type is read from the file's own bytes, never from the client's Content-Type or filename.
// SVG is left out on purpose: it can carry script.
const FORMATS: Record<string, { mime: string; ext: string }> = {
  jpg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
  gif: { mime: "image/gif", ext: "gif" },
  avif: { mime: "image/avif", ext: "avif" },
};

/** A rejected upload. `status` is the HTTP status to answer with. */
export class MediaFileError extends Error {
  constructor(
    readonly status: 400 | 413 | 415,
    message: string,
  ) {
    super(message);
  }
}

export function fileErrorResponse(e: unknown): Response | null {
  return e instanceof MediaFileError
    ? Response.json({ error: e.message }, { status: e.status })
    : null;
}

/** Check the file is a jpeg, png, webp, gif or avif of at most 10 MB, then store it in Blob under `media/`. */
export async function uploadImage(file: File): Promise<StoredFile> {
  if (file.size === 0) throw new MediaFileError(400, "The file is empty");
  if (file.size > MAX_IMAGE_BYTES)
    throw new MediaFileError(413, "The file is larger than 10 MB");

  const bytes = Buffer.from(await file.arrayBuffer());
  let size: ReturnType<typeof imageSize> | undefined;
  try {
    size = imageSize(bytes);
  } catch {
    // not an image we can read: handled below
  }
  const format = size?.type ? FORMATS[size.type] : undefined;
  if (!size || !format)
    throw new MediaFileError(
      415,
      "Only jpeg, png, webp, gif and avif images are accepted",
    );

  const stem =
    file.name
      .replace(/\.[^.]*$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "image";
  const blob = await put(`media/${stem}.${format.ext}`, bytes, {
    access: "public",
    addRandomSuffix: true,
    contentType: format.mime,
  });
  return {
    path: blob.pathname,
    url: blob.url,
    mimeType: format.mime,
    width: size.width ?? null,
    height: size.height ?? null,
  };
}

/** Delete a file from Blob. Never throws: it runs after the database change is already committed. */
export async function deleteBlob(url: string): Promise<void> {
  try {
    await del(url);
  } catch (e) {
    console.error("Could not delete blob", url, e);
  }
}
