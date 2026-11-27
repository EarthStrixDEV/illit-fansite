import { describe, expect, it } from "vitest";
import {
  blogGradient,
  calendarCells,
  cleanQuery,
  dayOf,
  isBlogSlug,
  isMonth,
  metaLine,
  monthLabel,
  monthOf,
  monthRange,
  popularTags,
  tagFromParams,
  tagToSearch,
} from "@/lib/blog/public-view";

const tags = [
  { slug: "trivia", name: "Trivia", count: 2 },
  { slug: "fun", name: "Fun", count: 3 },
  { slug: "era-recap", name: "Era Recap", count: 2 },
  { slug: "song-analysis", name: "Song Analysis", count: 2 },
];

describe("slugs and search text", () => {
  it("accepts lowercase letters, digits and hyphens only", () => {
    expect(isBlogSlug("era-recap-2026")).toBe(true);
    for (const bad of ["", "-x", "A", "a b", "a/b", "a_b", "x".repeat(121)])
      expect(isBlogSlug(bad), bad).toBe(false);
  });

  it("trims and collapses search text, cuts it to 80 characters, and maps blank to null", () => {
    expect(cleanQuery("  hello   world \n")).toBe("hello world");
    expect(cleanQuery("   ")).toBeNull();
    expect(cleanQuery(null)).toBeNull();
    expect(cleanQuery(undefined)).toBeNull();
    expect(cleanQuery("x".repeat(200))).toHaveLength(80);
    expect(cleanQuery(`${"x".repeat(79)}  y`)).toBe("x".repeat(79));
  });
});

describe("URL state", () => {
  it("reads the tag from the URL, ignoring a tag that has no posts", () => {
    expect(tagFromParams({ tag: "fun" }, tags)).toBe("fun");
    expect(tagFromParams({ tag: ["trivia", "fun"] }, tags)).toBe("trivia");
    expect(tagFromParams({ tag: "gone" }, tags)).toBeNull();
    expect(tagFromParams({}, tags)).toBeNull();
    expect(tagFromParams({ tag: "fun" }, [])).toBeNull();
  });

  it("writes the tag back and leaves it out for 'all'", () => {
    expect(tagToSearch("fun")).toBe("?tag=fun");
    expect(tagToSearch(null)).toBe("");
  });
});

describe("tags", () => {
  it("puts the most used tags first, ties by name, and honours the limit", () => {
    expect(popularTags(tags).map((t) => t.slug)).toEqual([
      "fun",
      "era-recap",
      "song-analysis",
      "trivia",
    ]);
    expect(popularTags(tags, 2)).toHaveLength(2);
    expect(tags[0].slug).toBe("trivia"); // the input is not reordered
  });
});

describe("cover fallback and labels", () => {
  it("gives the same post the same gradient", () => {
    expect(blogGradient("a-post")).toBe(blogGradient("a-post"));
    expect(blogGradient("a-post")).toMatch(/^linear-gradient\(/);
    const seen = new Set(
      Array.from({ length: 40 }, (_, i) => blogGradient(`post-${i}`)),
    );
    expect(seen.size).toBeGreaterThan(3);
  });

  it("formats the date and reading time", () => {
    expect(metaLine("2026-10-18T06:00:00.000000Z", 5)).toBe(
      "Oct 18, 2026 · 5 min read",
    );
  });
});

describe("calendar", () => {
  it("names and ranges a month", () => {
    expect(monthLabel("2026-10")).toBe("October 2026");
    expect(monthLabel("oops")).toBe("oops");
    expect(isMonth("2026-12")).toBe(true);
    expect(isMonth("2026-13")).toBe(false);
    expect(monthRange("2026-12")).toEqual({
      start: "2026-12-01T00:00:00.000Z",
      end: "2027-01-01T00:00:00.000Z",
    });
    expect(monthRange("2026-00")).toBeNull();
  });

  it("takes the month and day from the UTC date", () => {
    const late = new Date("2026-10-31T23:30:00Z");
    expect(monthOf(late)).toBe("2026-10");
    expect(dayOf(late)).toBe("2026-10-31");
  });

  it("lays October 2026 out Sunday first, padded to whole weeks, with posts and today marked", () => {
    const cells = calendarCells(
      {
        month: "2026-10",
        days: [
          { date: "2026-10-18", slug: "a", title: "A" },
          { date: "2026-10-17", slug: "b", title: "B" },
        ],
      },
      "2026-10-18",
    );
    // 1 October 2026 is a Thursday: four blanks, then 31 days, then padding to 35 cells.
    expect(cells).toHaveLength(35);
    expect(cells.slice(0, 4).every((c) => c.day === null)).toBe(true);
    expect(cells[4].day).toBe(1);
    expect(cells.filter((c) => c.day !== null)).toHaveLength(31);
    expect(cells.filter((c) => c.post).map((c) => c.day)).toEqual([17, 18]);
    expect(cells.filter((c) => c.today).map((c) => c.day)).toEqual([18]);
  });

  it("handles a month that starts on Sunday and a bad month", () => {
    const feb = calendarCells({ month: "2026-02", days: [] }, "2026-10-18");
    expect(feb).toHaveLength(28);
    expect(feb[0].day).toBe(1);
    expect(feb.some((c) => c.today)).toBe(false);
    expect(calendarCells({ month: "", days: [] }, "2026-10-18")).toEqual([]);
  });
});
