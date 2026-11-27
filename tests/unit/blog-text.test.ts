import { describe, expect, it } from "vitest";
import { excerptFrom, readingMinutes } from "@/lib/blog/text";
import { tagColor } from "@/lib/blog/types";

describe("readingMinutes", () => {
  it("is at least one minute", () => {
    expect(readingMinutes("")).toBe(1);
    expect(readingMinutes("short")).toBe(1);
  });

  it("counts words, ignoring Markdown syntax and code", () => {
    const words = Array.from({ length: 430 }, (_, i) => `w${i}`).join(" ");
    expect(readingMinutes(`# Title\n\n${words}`)).toBe(2);
    expect(readingMinutes("```\n" + words + "\n```")).toBe(1);
  });

  it("counts Thai characters, which have no spaces between words", () => {
    expect(readingMinutes("ก".repeat(1200))).toBe(3);
  });
});

describe("excerptFrom", () => {
  it("returns short text whole, without Markdown", () => {
    expect(excerptFrom("# Hi\n\nA **bold** [link](https://x.y) here.")).toBe(
      "Hi A bold link here.",
    );
  });

  it("cuts long text at a word and adds an ellipsis", () => {
    const out = excerptFrom("word ".repeat(100), 40);
    expect(out.endsWith("…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(41);
    expect(out).not.toMatch(/wor…$/);
  });
});

describe("tagColor", () => {
  it("uses the design colour for known tags and a stable fallback for others", () => {
    expect(tagColor("trivia")).toBe("#DCE6FF");
    expect(tagColor("custom")).toBe(tagColor("custom"));
    expect(tagColor("custom")).toMatch(/^#[0-9A-F]{6}$/);
  });
});
