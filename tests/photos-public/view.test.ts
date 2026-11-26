import { describe, expect, it } from "vitest";
import type {
  PhotoFilterAlbum,
  PhotoFilters,
  PhotoItem,
} from "@/lib/photos/public-types";
import {
  cellStyle,
  groupByAlbum,
  knownEras,
  knownTotal,
  lightboxNeighbours,
  monthYear,
  pageSizeFor,
  photoLabel,
  sectionKicker,
  shuffled,
  summaryLine,
  viewFromParams,
  viewToSearch,
} from "@/lib/photos/public-view";

const album = (
  slug: string,
  count: number,
  date: string | null = null,
): PhotoFilterAlbum => ({
  slug,
  title: slug.toUpperCase(),
  albumType: "mini_album",
  releaseDate: date,
  themeFrom: null,
  themeTo: null,
  count,
});
const photo = (
  id: string,
  albumSlug: string | null,
  extra: Partial<PhotoItem> = {},
): PhotoItem => ({
  id,
  url: `https://example.com/${id}.webp`,
  width: 800,
  height: 800,
  alt: null,
  caption: null,
  credit: "c",
  sourceUrl: null,
  kind: null,
  takenOn: null,
  albumSlug,
  memberSlugs: [],
  ...extra,
});

const filters: PhotoFilters = {
  albums: [album("new", 5, "2026-07-22"), album("old", 3, "2024-03-25")],
  members: [
    { slug: "ay", stageName: "Ay", colorHex: "#ff4f9a", count: 4 },
    { slug: "bee", stageName: "Bee", colorHex: "#4d7cff", count: 6 },
  ],
  total: 9,
};

describe("URL state", () => {
  it("uses a valid ?layout= and falls back to the setting for anything else", () => {
    expect(viewFromParams({ layout: "grid" }, filters, "mosaic").layout).toBe(
      "grid",
    );
    for (const layout of ["spiral", "", "GRID", undefined])
      expect(viewFromParams({ layout }, filters, "collage").layout).toBe(
        "collage",
      );
    expect(
      viewFromParams({ layout: ["masonry", "grid"] }, filters, "mosaic").layout,
    ).toBe("masonry");
  });

  it("keeps an era and member that exist and ignores the rest", () => {
    expect(
      viewFromParams({ album: "old", member: "bee" }, filters, "mosaic"),
    ).toEqual({
      layout: "mosaic",
      album: "old",
      member: "bee",
    });
    expect(
      viewFromParams({ album: "gone", member: "nobody" }, filters, "mosaic"),
    ).toMatchObject({
      album: null,
      member: null,
    });
  });

  it("writes only what differs from the defaults", () => {
    expect(
      viewToSearch({ layout: "mosaic", album: null, member: null }, "mosaic"),
    ).toBe("");
    expect(
      viewToSearch({ layout: "grid", album: "old", member: "ay" }, "mosaic"),
    ).toBe("?layout=grid&album=old&member=ay");
    expect(
      viewToSearch({ layout: "grid", album: null, member: null }, "grid"),
    ).toBe("");
  });
});

describe("era sections", () => {
  it("groups by era in era order, keeps photo order, and puts the rest last", () => {
    const items = [
      photo("1", "old"),
      photo("2", "new"),
      photo("3", null),
      photo("4", "old"),
      photo("5", "unknown"),
      photo("6", "new"),
    ];
    const sections = groupByAlbum(items, filters.albums);
    expect(sections.map((s) => [s.key, s.items.map((i) => i.id)])).toEqual([
      ["new", ["2", "6"]],
      ["old", ["1", "4"]],
      ["other", ["3", "5"]],
    ]);
    expect(sections[2].album).toBeNull();
  });

  it("leaves out eras with no photos and returns nothing for no photos", () => {
    expect(
      groupByAlbum([photo("1", "old")], filters.albums).map((s) => s.key),
    ).toEqual(["old"]);
    expect(groupByAlbum([], filters.albums)).toEqual([]);
  });

  it("describes an era by type and month", () => {
    expect(monthYear("2026-07-22")).toBe("Jul 2026");
    expect(monthYear(null)).toBeNull();
    expect(sectionKicker(filters.albums[0])).toBe("Mini album · Jul 2026");
    expect(sectionKicker(album("x", 1))).toBe("Mini album");
    expect(sectionKicker(null)).toBe("Not tied to a release");
  });
});

describe("counts", () => {
  it("knows the photo and era counts when the filters say so", () => {
    expect(knownTotal(filters, { album: null, member: null })).toBe(9);
    expect(knownTotal(filters, { album: "new", member: null })).toBe(5);
    expect(knownTotal(filters, { album: null, member: "bee" })).toBe(6);
    expect(knownTotal(filters, { album: "new", member: "bee" })).toBeNull();
    expect(knownEras(filters, { album: null, member: null })).toBe(2);
    expect(knownEras(filters, { album: "old", member: null })).toBe(1);
    expect(knownEras(filters, { album: null, member: "ay" })).toBeNull();
  });

  it("words the live region with plurals and the layout name", () => {
    expect(summaryLine(12, 3, "mosaic")).toBe("12 photos · 3 eras · Mosaic");
    expect(summaryLine(1, 1, "endless")).toBe("1 photo · 1 era · Endless");
    expect(summaryLine(0, 0, "grid")).toBe("0 photos · 0 eras · Grid");
  });

  it("loads 12 at a time in the endless layout and the API maximum otherwise", () => {
    expect(pageSizeFor("endless")).toBe(12);
    expect(pageSizeFor("mosaic")).toBe(24);
  });
});

describe("photo cells", () => {
  it("names a photo by alt text, then caption, then its position", () => {
    expect(
      photoLabel(photo("1", null, { alt: "Alt", caption: "Cap" }), 3),
    ).toBe("Alt");
    expect(photoLabel(photo("1", null, { caption: "Cap" }), 3)).toBe("Cap");
    expect(photoLabel(photo("1", null, { alt: "  " }), 3)).toBe("Photo 3");
  });

  it("shapes mosaic cells by the photo's own orientation", () => {
    const wide = { width: 1600, height: 900 };
    const tall = { width: 900, height: 1600 };
    const sq = { width: 1000, height: 1000 };
    // Index 0 is a big cell, index 2 a mid one, index 1 a small one.
    expect(cellStyle("mosaic", sq, 0).className).toBe("s1");
    expect(cellStyle("mosaic", wide, 0).className).toBe("s2");
    expect(cellStyle("mosaic", tall, 0).className).toBe("s7");
    expect(cellStyle("mosaic", tall, 2).className).toBe("s4");
    expect(cellStyle("mosaic", wide, 2).className).toBe("s5");
    expect(cellStyle("mosaic", sq, 1).className).toBe("s6");
    expect(cellStyle("endless", sq, 0)).toEqual(cellStyle("mosaic", sq, 0));
  });

  it("falls back to a square when the size is unknown", () => {
    expect(
      cellStyle("mosaic", { width: null, height: null }, 0).className,
    ).toBe("s1");
    expect(cellStyle("masonry", { width: null, height: 5 }, 0).className).toBe(
      "a3",
    );
  });

  it("picks masonry aspects by orientation and tilts collage photos", () => {
    expect(
      cellStyle("masonry", { width: 1600, height: 900 }, 0).className,
    ).toBe("a4");
    expect(
      cellStyle("masonry", { width: 900, height: 1600 }, 0).className,
    ).toBe("a1");
    expect(
      cellStyle("masonry", { width: 900, height: 1600 }, 1).className,
    ).toBe("a5");
    expect(cellStyle("collage", photo("1", null), 0).rotation).toBe("-4deg");
    expect(cellStyle("collage", photo("1", null), 9).rotation).toBe("-4deg");
    expect(cellStyle("grid", photo("1", null), 0)).toEqual({
      className: "",
      rotation: null,
    });
  });
});

describe("shuffle", () => {
  const list = [1, 2, 3, 4, 5, 6];

  it("returns every item once and leaves the input alone", () => {
    const out = shuffled(list, () => 0.37);
    expect([...out].sort()).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("is decided by the injected random source", () => {
    expect(shuffled(list, () => 0.99)).toEqual(list);
    const seq = [0.1, 0.9, 0.5, 0.2, 0.7];
    const run = () => {
      let i = 0;
      return shuffled(list, () => seq[i++ % seq.length]);
    };
    expect(run()).toEqual(run());
    expect(run()).not.toEqual(list);
  });

  it("handles empty and single lists, and a random source that returns 1", () => {
    expect(shuffled([], () => 0.5)).toEqual([]);
    expect(shuffled(["a"], () => 0.5)).toEqual(["a"]);
    expect([...shuffled(list, () => 1)].sort()).toEqual(list);
  });
});

describe("lightbox neighbours", () => {
  it("wraps around at both ends", () => {
    expect(lightboxNeighbours(5, 0)).toEqual({ prev: 4, next: 1 });
    expect(lightboxNeighbours(5, 4)).toEqual({ prev: 3, next: 0 });
    expect(lightboxNeighbours(5, 2)).toEqual({ prev: 1, next: 3 });
  });

  it("stays put with one photo or none", () => {
    expect(lightboxNeighbours(1, 0)).toEqual({ prev: 0, next: 0 });
    expect(lightboxNeighbours(0, 0)).toEqual({ prev: 0, next: 0 });
  });
});
