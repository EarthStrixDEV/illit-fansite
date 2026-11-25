import { describe, expect, it } from "vitest";
import type { MediaItem } from "@/lib/media/types";
import {
  fileName,
  filterMedia,
  mediaStatus,
  orientation,
} from "@/lib/media/view";

const item = (over: Partial<MediaItem>): MediaItem => ({
  id: "1",
  path: "media/hero-abc.webp",
  url: "https://blob/hero-abc.webp",
  mimeType: "image/webp",
  width: 1600,
  height: 900,
  alt: "A sticker sheet",
  credit: "Fan Hub",
  kind: "graphics",
  license: "own",
  sourceUrl: null,
  uploadedBy: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  usageCount: 0,
  needsAttention: false,
  ...over,
});

describe("mediaStatus", () => {
  it("reports the first thing still missing", () => {
    expect(mediaStatus({ alt: "", license: "todo" }).label).toBe(
      "Alt text missing",
    );
    expect(mediaStatus({ alt: null, license: "own" }).label).toBe(
      "Alt text missing",
    );
    expect(mediaStatus({ alt: "x", license: "todo" })).toEqual({
      label: "License TODO",
      tone: "bad",
    });
    expect(mediaStatus({ alt: "x", license: "press" })).toEqual({
      label: "Ready",
      tone: "ok",
    });
  });

  it("treats whitespace-only alt text as missing", () => {
    expect(mediaStatus({ alt: "   ", license: "own" }).tone).toBe("warn");
  });
});

describe("orientation", () => {
  it("derives it from the pixel size", () => {
    expect(orientation(1600, 900)).toBe("wide");
    expect(orientation(900, 1600)).toBe("tall");
    expect(orientation(1000, 1000)).toBe("sq");
    expect(orientation(null, null)).toBe("sq");
  });
});

describe("filterMedia", () => {
  const items = [
    item({ id: "1", path: "media/hero-abc.webp", kind: "graphics" }),
    item({
      id: "2",
      path: "media/cover-bomb.webp",
      kind: "covers",
      alt: "Bomb cover",
      credit: "BELIFT LAB press kit",
    }),
    item({ id: "3", path: "media/yunah.webp", kind: "photos", alt: null }),
  ];

  it("filters by type", () => {
    expect(
      filterMedia(items, { q: "", kind: "covers" }).map((i) => i.id),
    ).toEqual(["2"]);
    expect(filterMedia(items, { q: "", kind: "all" })).toHaveLength(3);
  });

  it("searches file name, alt text and credit without caring about case", () => {
    expect(
      filterMedia(items, { q: "YUNAH", kind: "all" }).map((i) => i.id),
    ).toEqual(["3"]);
    expect(
      filterMedia(items, { q: "bomb cover", kind: "all" }).map((i) => i.id),
    ).toEqual(["2"]);
    expect(
      filterMedia(items, { q: "press kit", kind: "all" }).map((i) => i.id),
    ).toEqual(["2"]);
    expect(filterMedia(items, { q: "nothing", kind: "all" })).toEqual([]);
  });

  it("combines search and type", () => {
    expect(
      filterMedia(items, { q: "webp", kind: "photos" }).map((i) => i.id),
    ).toEqual(["3"]);
  });
});

describe("fileName", () => {
  it("keeps the last path segment", () => {
    expect(fileName("media/hero-abc.webp")).toBe("hero-abc.webp");
    expect(fileName("plain.png")).toBe("plain.png");
  });
});
