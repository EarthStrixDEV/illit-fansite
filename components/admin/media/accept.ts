import type { MediaKind } from "@/lib/media/types";

// `accept` is only a hint for the file picker: the server reads the real type from the file's bytes.
export const ACCEPT_IMAGES =
  "image/jpeg,image/png,image/webp,image/gif,image/avif";
export const ACCEPT_MODELS = ".glb,model/gltf-binary";
export const ACCEPT_ANY = `${ACCEPT_IMAGES},${ACCEPT_MODELS}`;

export const acceptFor = (kind: MediaKind) =>
  kind === "models" ? ACCEPT_MODELS : ACCEPT_IMAGES;

export const isGlbName = (name: string) => /\.glb$/i.test(name);
