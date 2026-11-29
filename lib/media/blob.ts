// Vercel Blob storage and image / .glb model validation for the media library.
import { del, put } from "@vercel/blob";
import { imageSize } from "image-size";
import { MODEL_MIME } from "../city/types";
import type { StoredFile } from "./queries";
import type { MediaKind } from "./types";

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

// A .glb is uploaded through our own route, not straight to Blob, and Vercel serverless functions
// reject request bodies over about 4.5 MB (a platform limit, so a bigger file never reaches this code).
// 4 MB leaves room for the multipart form fields. A bigger model needs a direct-to-Blob client upload.
export const MAX_MODEL_BYTES = 4 * 1024 * 1024;

// Binary glTF 2.0 header: magic "glTF", version, total length (all uint32 little-endian), then the
// first chunk's length and type, which must be JSON. https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#binary-gltf-layout
const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const GLB_CHUNK_JSON = 0x4e4f534a;
const GLB_HEADER_BYTES = 12;
const GLB_CHUNK_HEADER_BYTES = 8;

/** Why `bytes` is not a binary glTF 2.0 file, or null when its header is sound. */
function glbProblem(bytes: Buffer): string | null {
  const notGlb = "The file is not a binary glTF (.glb) model";
  if (bytes.length < GLB_HEADER_BYTES + GLB_CHUNK_HEADER_BYTES)
    return `${notGlb}: it is too short`;
  if (bytes.readUInt32LE(0) !== GLB_MAGIC)
    return `${notGlb}: it does not start with the glTF header`;
  if (bytes.readUInt32LE(4) !== GLB_VERSION)
    return "Only glTF version 2 models are accepted";
  if (bytes.readUInt32LE(8) !== bytes.length)
    return "The .glb is damaged: its length field does not match the file size";
  const jsonLength = bytes.readUInt32LE(GLB_HEADER_BYTES);
  if (
    bytes.readUInt32LE(GLB_HEADER_BYTES + 4) !== GLB_CHUNK_JSON ||
    GLB_HEADER_BYTES + GLB_CHUNK_HEADER_BYTES + jsonLength > bytes.length
  )
    return "The .glb is damaged: its first chunk is not a complete JSON chunk";
  return null;
}

const looksLikeGlb = (bytes: Buffer) =>
  bytes.length >= 4 && bytes.readUInt32LE(0) === GLB_MAGIC;

function readImage(bytes: Buffer) {
  try {
    return imageSize(bytes);
  } catch {
    return undefined; // not an image we can read
  }
}

/** The file name without extension as a short, URL-safe stem. */
function stemOf(name: string, fallback: string): string {
  return (
    name
      .replace(/\.[^.]*$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || fallback
  );
}

async function store(
  name: string,
  bytes: Buffer,
  kind: { ext: string; mime: string; fallbackStem: string },
): Promise<Pick<StoredFile, "path" | "url" | "mimeType">> {
  const blob = await put(
    `media/${stemOf(name, kind.fallbackStem)}.${kind.ext}`,
    bytes,
    { access: "public", addRandomSuffix: true, contentType: kind.mime },
  );
  return { path: blob.pathname, url: blob.url, mimeType: kind.mime };
}

/** Check the file is a jpeg, png, webp, gif or avif of at most 10 MB, then store it in Blob under `media/`. */
export async function uploadImage(file: File): Promise<StoredFile> {
  if (file.size === 0) throw new MediaFileError(400, "The file is empty");
  if (file.size > MAX_IMAGE_BYTES)
    throw new MediaFileError(413, "The file is larger than 10 MB");

  const bytes = Buffer.from(await file.arrayBuffer());
  const size = readImage(bytes);
  const format = size?.type ? FORMATS[size.type] : undefined;
  if (!size || !format)
    throw new MediaFileError(
      415,
      looksLikeGlb(bytes)
        ? "This is a .glb 3D model: set the type to 3D models"
        : "Only jpeg, png, webp, gif and avif images are accepted",
    );

  const stored = await store(file.name, bytes, {
    ext: format.ext,
    mime: format.mime,
    fallbackStem: "image",
  });
  return { ...stored, width: size.width ?? null, height: size.height ?? null };
}

/** Check the file is a binary glTF 2.0 model of at most 4 MB, then store it in Blob under `media/`. */
export async function uploadModel(file: File): Promise<StoredFile> {
  if (file.size === 0) throw new MediaFileError(400, "The file is empty");
  if (file.size > MAX_MODEL_BYTES)
    throw new MediaFileError(
      413,
      "The model is larger than 4 MB, the most the server accepts in one upload",
    );

  const bytes = Buffer.from(await file.arrayBuffer());
  const problem = glbProblem(bytes);
  if (problem)
    throw new MediaFileError(
      415,
      readImage(bytes)
        ? "This is an image, not a .glb model: set the type to Photos, Covers or Graphics"
        : problem,
    );

  const stored = await store(file.name, bytes, {
    ext: "glb",
    mime: MODEL_MIME,
    fallbackStem: "model",
  });
  return { ...stored, width: null, height: null };
}

/** Upload by media kind: 'models' takes a .glb, every other kind takes an image. */
export function uploadMedia(file: File, kind: MediaKind): Promise<StoredFile> {
  return kind === "models" ? uploadModel(file) : uploadImage(file);
}

/** Delete a file from Blob. Never throws: it runs after the database change is already committed. */
export async function deleteBlob(url: string): Promise<void> {
  try {
    await del(url);
  } catch (e) {
    console.error("Could not delete blob", url, e);
  }
}
