import { describe, expect, it } from "vitest";
import type { MemberSummary } from "@/lib/members/public-types";
import {
  accentDeep,
  allPositions,
  cardTag,
  filterByPosition,
  formatDate,
  isMemberSlug,
  neighbours,
  safeColor,
  safeHttpUrl,
  sortMembers,
} from "@/lib/members/public-view";

const member = (
  over: Partial<MemberSummary> & { slug: string },
): MemberSummary => ({
  stageName: over.slug,
  nameNative: null,
  colorHex: "#B8C8FF",
  birthDate: null,
  nationality: null,
  positions: [],
  avatar: null,
  fact: null,
  ...over,
});

const A = member({
  slug: "a",
  stageName: "Ava",
  birthDate: "2007-06-26",
  positions: ["Vocal"],
});
const B = member({
  slug: "b",
  stageName: "Bo",
  birthDate: "2004-01-15",
  positions: ["Dancer", "Vocal"],
});
const C = member({ slug: "c", stageName: "Cy" });

describe("position filter", () => {
  it("collects every position once, sorted", () => {
    expect(allPositions([A, B, C])).toEqual(["Dancer", "Vocal"]);
  });

  it("has no positions to filter by while none are listed", () => {
    expect(allPositions([C, member({ slug: "d" })])).toEqual([]);
  });

  it("keeps members that have the chosen position, and everyone for no filter", () => {
    expect(filterByPosition([A, B, C], "Vocal").map((m) => m.slug)).toEqual([
      "a",
      "b",
    ]);
    expect(filterByPosition([A, B, C], "Dancer").map((m) => m.slug)).toEqual([
      "b",
    ]);
    expect(filterByPosition([A, B, C], null)).toEqual([A, B, C]);
    expect(filterByPosition([A, B, C], "Rapper")).toEqual([]);
  });
});

describe("sorting", () => {
  it("keeps the incoming (sort_order) order by default", () => {
    expect(sortMembers([C, A, B], "order").map((m) => m.slug)).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("sorts by age, oldest first, with unknown birth dates last", () => {
    expect(sortMembers([C, A, B], "age").map((m) => m.slug)).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("sorts by name without changing the input", () => {
    const input = [C, A, B];
    expect(sortMembers(input, "name").map((m) => m.stageName)).toEqual([
      "Ava",
      "Bo",
      "Cy",
    ]);
    expect(input.map((m) => m.slug)).toEqual(["c", "a", "b"]);
  });
});

describe("neighbours", () => {
  it("wraps around the list", () => {
    expect(neighbours([A, B, C], "a")).toEqual({ prev: C, next: B });
    expect(neighbours([A, B, C], "c")).toEqual({ prev: B, next: A });
  });

  it("is null for one member or an unknown slug", () => {
    expect(neighbours([A], "a")).toBeNull();
    expect(neighbours([A, B], "zzz")).toBeNull();
  });
});

describe("safe values", () => {
  it("accepts #rrggbb colors only", () => {
    expect(safeColor("#A8EBD9")).toBe("#A8EBD9");
    for (const bad of ["red", "#fff", "#12345g", "url(x)", "", null, undefined])
      expect(safeColor(bad)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(safeColor("red")).not.toBe("red");
  });

  it("accepts http(s) links only", () => {
    expect(safeHttpUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHttpUrl("http://example.com")).toBe("http://example.com/");
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,x",
      "not a url",
      "",
      null,
    ])
      expect(safeHttpUrl(bad)).toBeNull();
  });

  it("accepts only slugs the CMS can produce", () => {
    expect(isMemberSlug("yunah")).toBe(true);
    expect(isMemberSlug("min-ju2")).toBe(true);
    for (const bad of ["", "Yunah", "a b", "../x", "-x", "a/b"])
      expect(isMemberSlug(bad)).toBe(false);
  });
});

describe("formatting", () => {
  it("formats a date without shifting the day", () => {
    expect(formatDate("2007-06-26")).toBe("Jun 26, 2007");
    expect(formatDate("2026-05-01T09:00:00.000Z")).toBe("May 1, 2026");
    expect(formatDate(null)).toBeNull();
    expect(formatDate("soon")).toBeNull();
  });

  it("builds a card tag from whatever is known", () => {
    expect(
      cardTag(
        member({ slug: "x", nameNative: "원희", nationality: "South Korean" }),
      ),
    ).toBe("원희 · South Korean");
    expect(cardTag(member({ slug: "x", nameNative: "원희" }))).toBe("원희");
    expect(cardTag(member({ slug: "x" }))).toBeNull();
  });
});

// WCAG relative luminance, to check the accent text is readable on the page tint it sits on.
const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: number[]) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("accentDeep", () => {
  const colors = [
    "#FFB3D1",
    "#B8C8FF",
    "#FFD9A8",
    "#A8EBD9",
    "#E0C4FF",
    "#FFFFFF",
    "#000000",
  ];

  it.each(colors)(
    "is readable on the member's 20% tint over the light page (%s)",
    (hex) => {
      const base = rgb("#F6F8FF");
      const tint = rgb(hex).map((c, i) => c * 0.2 + base[i] * 0.8);
      expect(accentDeep(hex)).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(rgb(accentDeep(hex)), tint)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("keeps the hue of the color it deepens", () => {
    const [r, g, b] = rgb(accentDeep("#A8EBD9")); // mint
    expect(g).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(r);
  });
});
