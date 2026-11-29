import { describe, expect, it } from "vitest";
import { MODEL_MIME } from "@/lib/city/types";
import { uploadFieldsSchema } from "@/lib/media/schema";
import {
  isModelMime,
  kindMatchesMime,
  needsAlt,
  type MediaItem,
} from "@/lib/media/types";
import {
  filterMedia,
  KIND_LABEL,
  mediaStatus,
  onlyImages,
} from "@/lib/media/view";

const item = (over: Partial<MediaItem>): MediaItem => ({
  id: "1",
  path: "media/cafe-abc.glb",
  url: "https://blob/cafe-abc.glb",
  mimeType: MODEL_MIME,
  width: null,
  height: null,
  alt: null,
  credit: "Fan Hub",
  kind: "models",
  license: "own",
  sourceUrl: null,
  uploadedBy: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  usageCount: 0,
  needsAttention: false,
  ...over,
});

describe("mediaStatus for models", () => {
  it("never asks a model for alt text", () => {
    expect(mediaStatus({ kind: "models", alt: null, license: "own" })).toEqual({
      label: "Ready",
      tone: "ok",
    });
  });

  it("still flags an unknown license", () => {
    expect(mediaStatus({ kind: "models", alt: null, license: "todo" })).toEqual(
      { label: "License TODO", tone: "bad" },
    );
  });

  it("still asks an image for alt text", () => {
    expect(mediaStatus({ kind: "photos", alt: "", license: "own" }).label).toBe(
      "Alt text missing",
    );
  });
});

describe("kinds and mime types", () => {
  it("only 3D models skip alt text", () => {
    expect(needsAlt("models")).toBe(false);
    expect(needsAlt("photos")).toBe(true);
    expect(needsAlt("covers")).toBe(true);
    expect(needsAlt("graphics")).toBe(true);
  });

  it("a .glb fits only the models kind, an image never does", () => {
    expect(isModelMime(MODEL_MIME)).toBe(true);
    expect(kindMatchesMime("models", MODEL_MIME)).toBe(true);
    expect(kindMatchesMime("photos", MODEL_MIME)).toBe(false);
    expect(kindMatchesMime("models", "image/png")).toBe(false);
    expect(kindMatchesMime("covers", "image/png")).toBe(true);
  });

  it("has a label for the models filter tab", () => {
    expect(KIND_LABEL.models).toBe("3D models");
  });
});

describe("library list", () => {
  const items = [
    item({ id: "m", path: "media/cafe-abc.glb" }),
    item({
      id: "i",
      path: "media/hero.webp",
      mimeType: "image/webp",
      kind: "graphics",
      alt: "A sticker sheet",
    }),
  ];

  it("filters the 3D models tab and searches model file names", () => {
    expect(
      filterMedia(items, { q: "", kind: "models" }).map((i) => i.id),
    ).toEqual(["m"]);
    expect(
      filterMedia(items, { q: "cafe", kind: "all" }).map((i) => i.id),
    ).toEqual(["m"]);
  });

  it("pickers that show a picture drop models", () => {
    expect(onlyImages(items).map((i) => i.id)).toEqual(["i"]);
  });
});

describe("upload fields", () => {
  const base = { credit: "Fan Hub" };

  it("a model needs no alt text", () => {
    expect(
      uploadFieldsSchema.safeParse({ ...base, kind: "models" }).success,
    ).toBe(true);
  });

  it("an image still needs alt text, with or without a kind", () => {
    const missing = uploadFieldsSchema.safeParse({ ...base, kind: "photos" });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]).toMatchObject({
      path: ["alt"],
      message: "alt is required",
    });
    expect(uploadFieldsSchema.safeParse(base).success).toBe(false);
    expect(uploadFieldsSchema.safeParse({ ...base, alt: "x" }).data?.kind).toBe(
      "photos",
    );
  });
});
