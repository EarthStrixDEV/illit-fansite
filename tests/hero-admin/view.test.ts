import { describe, expect, it } from "vitest";
import {
  ctaUrlProblem,
  imageProblem,
  slideIssues,
  slideState,
  windowLabel,
} from "@/lib/hero/admin-view";

const NOW = new Date("2030-06-15T12:00:00Z");

describe("slideState", () => {
  const slide = (
    status: "draft" | "published",
    showFrom: string | null = null,
    showUntil: string | null = null,
  ) => ({ status, showFrom, showUntil });

  it("is a draft whatever the window says", () => {
    expect(slideState(slide("draft"), NOW)).toBe("draft");
    expect(
      slideState(
        slide("draft", "2030-01-01T00:00:00Z", "2031-01-01T00:00:00Z"),
        NOW,
      ),
    ).toBe("draft");
  });

  it("is live with no window, an open side, or inside the window", () => {
    expect(slideState(slide("published"), NOW)).toBe("live");
    expect(slideState(slide("published", "2030-06-01T00:00:00Z"), NOW)).toBe(
      "live",
    );
    expect(
      slideState(slide("published", null, "2030-07-01T00:00:00Z"), NOW),
    ).toBe("live");
    expect(
      slideState(
        slide("published", "2030-06-01T00:00:00Z", "2030-07-01T00:00:00Z"),
        NOW,
      ),
    ).toBe("live");
  });

  it("is scheduled before show_from", () => {
    expect(slideState(slide("published", "2030-06-16T00:00:00Z"), NOW)).toBe(
      "scheduled",
    );
  });

  it("is expired from show_until on (the end is exclusive)", () => {
    expect(
      slideState(slide("published", null, "2030-06-15T12:00:00Z"), NOW),
    ).toBe("expired");
    expect(
      slideState(slide("published", null, "2030-06-15T12:00:01Z"), NOW),
    ).toBe("live");
  });

  it("starts exactly at show_from (the start is inclusive)", () => {
    expect(slideState(slide("published", "2030-06-15T12:00:00Z"), NOW)).toBe(
      "live",
    );
  });
});

describe("windowLabel", () => {
  it("says Always, From, Until, or both ends in Seoul and Bangkok time", () => {
    expect(windowLabel({ showFrom: null, showUntil: null })).toBe("Always");
    expect(
      windowLabel({ showFrom: "2030-06-15T02:00:00Z", showUntil: null }),
    ).toBe("From Sat, Jun 15, 11:00 KST · 09:00 ICT");
    expect(
      windowLabel({ showFrom: null, showUntil: "2030-06-15T02:00:00Z" }),
    ).toBe("Until Sat, Jun 15, 11:00 KST · 09:00 ICT");
    expect(
      windowLabel({
        showFrom: "2030-06-15T02:00:00Z",
        showUntil: "2030-06-16T02:00:00Z",
      }),
    ).toBe(
      "Sat, Jun 15, 11:00 KST · 09:00 ICT → Sun, Jun 16, 11:00 KST · 09:00 ICT",
    );
  });
});

describe("ctaUrlProblem", () => {
  it.each([
    "/",
    "/music",
    "/music/sample?tab=a#b",
    "http://example.com",
    "https://example.com/path?q=1",
    "HTTPS://example.com",
  ])("accepts %s", (url) => {
    expect(ctaUrlProblem(url)).toBeNull();
  });

  it.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html;base64,AAAA",
    "vbscript:x",
    "//evil.example.com",
    "///evil.example.com",
    "/\\evil.example.com",
    "\\\\evil.example.com",
    "/\t/evil.example.com",
    "/\n/evil.example.com",
    "/a b",
    "music",
    "mailto:a@example.com",
    "https://",
    "https:evil.example.com",
    "http://exa mple.com",
    `/${"a".repeat(2000)}`,
  ])("rejects %j", (url) => {
    expect(ctaUrlProblem(url)).not.toBeNull();
  });
});

describe("slideIssues", () => {
  const field = (issues: ReturnType<typeof slideIssues>) =>
    issues.map((i) => i.field);

  it("accepts blank fields", () => {
    expect(
      slideIssues({
        headline: null,
        subline: null,
        ctaLabel: null,
        ctaUrl: null,
        showFrom: null,
        showUntil: null,
      }),
    ).toEqual([]);
  });

  it("wants the button text and the link together", () => {
    expect(field(slideIssues({ ctaLabel: "Go", ctaUrl: null }))).toEqual([
      "ctaUrl",
    ]);
    expect(field(slideIssues({ ctaLabel: null, ctaUrl: "/music" }))).toEqual([
      "ctaLabel",
    ]);
    expect(slideIssues({ ctaLabel: "Go", ctaUrl: "/music" })).toEqual([]);
  });

  it("checks a pair only when both fields are present (a PATCH may send one)", () => {
    expect(slideIssues({ ctaLabel: "Go" })).toEqual([]);
    expect(slideIssues({ ctaUrl: "/music" })).toEqual([]);
    expect(field(slideIssues({ ctaUrl: "//evil.example.com" }))).toEqual([
      "ctaUrl",
    ]);
  });

  it("wants the window to end after it starts", () => {
    const from = "2030-06-15T00:00:00Z";
    expect(
      field(slideIssues({ showFrom: from, showUntil: "2030-06-14T00:00:00Z" })),
    ).toEqual(["showUntil"]);
    expect(field(slideIssues({ showFrom: from, showUntil: from }))).toEqual([
      "showUntil",
    ]);
    expect(
      slideIssues({ showFrom: from, showUntil: "2030-06-15T00:00:01Z" }),
    ).toEqual([]);
    expect(slideIssues({ showFrom: from, showUntil: null })).toEqual([]);
    expect(slideIssues({ showUntil: "2030-06-14T00:00:00Z" })).toEqual([]);
  });

  it("limits the lengths", () => {
    expect(
      field(
        slideIssues({
          headline: "x".repeat(121),
          subline: "x".repeat(241),
          ctaLabel: "x".repeat(41),
          ctaUrl: "/music",
        }),
      ),
    ).toEqual(["headline", "subline", "ctaLabel"]);
  });
});

describe("imageProblem", () => {
  const ok = { mimeType: "image/webp", license: "own", alt: "Sample alt" };

  it("accepts a licensed image with alt text", () => {
    expect(imageProblem(ok, "published")).toBeNull();
  });

  it("refuses a license that is still TODO, for a draft too", () => {
    expect(imageProblem({ ...ok, license: "todo" }, "draft")).toMatch(
      /no license/i,
    );
  });

  it("refuses a file that is not an image", () => {
    expect(
      imageProblem({ ...ok, mimeType: "model/gltf-binary" }, "draft"),
    ).toMatch(/not an image/i);
  });

  it("wants alt text only to publish", () => {
    expect(imageProblem({ ...ok, alt: null }, "draft")).toBeNull();
    expect(imageProblem({ ...ok, alt: "   " }, "published")).toMatch(
      /alt text/i,
    );
  });
});
