import { describe, expect, it } from "vitest";
import {
  emptyDraft,
  isDirty,
  toDraft,
  validate,
  withSlug,
  withTitle,
} from "@/components/admin/settings/pages/draft";
import { hasRawHtml, slugify, type AdminPage } from "@/lib/pages/admin-view";

const page: AdminPage = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "about",
  title: "About",
  bodyMd: "Hello",
  status: "draft",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("slug from the title", () => {
  it("follows the title until the slug is edited by hand", () => {
    let d = withTitle(emptyDraft(), "About Us!");
    expect(d.slug).toBe("about-us");
    d = withTitle(d, "About the group");
    expect(d.slug).toBe("about-the-group");
    d = withSlug(d, "who-we-are");
    d = withTitle(d, "Something else");
    expect(d.slug).toBe("who-we-are");
  });

  it("never rewrites the slug of a saved page", () => {
    expect(withTitle(toDraft(page), "New title").slug).toBe("about");
  });

  it("turns accents, symbols and long titles into a valid slug, or nothing", () => {
    expect(slugify("  Café — Ünïcode  ")).toBe("cafe-unicode");
    expect(slugify("!!!")).toBe("");
    expect(slugify("a".repeat(120))).toHaveLength(80);
    expect(slugify("ilit 일릿")).toBe("ilit");
  });
});

describe("validate", () => {
  const ok = { ...emptyDraft(), title: "About", slug: "about" };

  it("accepts a good draft, even with an empty body", () => {
    expect(validate(ok).any).toBe(false);
  });

  it("names each problem", () => {
    expect(validate({ ...ok, title: "  " }).title).toBeTruthy();
    expect(validate({ ...ok, slug: "" }).slug).toBeTruthy();
    for (const slug of ["About", "a b", "-a", "a-", "a--b", "a_b"])
      expect(validate({ ...ok, slug }).slug, slug).toBeTruthy();
    expect(validate({ ...ok, bodyMd: "x".repeat(50_000) }).any).toBe(false);
    expect(validate({ ...ok, bodyMd: "x".repeat(50_001) }).bodyMd).toMatch(
      /limit by 1$/,
    );
  });
});

describe("isDirty", () => {
  it("ignores whether the slug was edited and sees real changes", () => {
    const base = toDraft(page);
    expect(isDirty({ ...base, slugEdited: false }, base)).toBe(false);
    expect(isDirty({ ...base, bodyMd: "Hello!" }, base)).toBe(true);
    expect(isDirty({ ...base, status: "published" }, base)).toBe(true);
  });
});

describe("hasRawHtml", () => {
  it("spots tags and comments in prose", () => {
    expect(hasRawHtml("Hi <b>there</b>")).toBe(true);
    expect(hasRawHtml("<script>alert(1)</script>")).toBe(true);
    expect(hasRawHtml("a <br/> b")).toBe(true);
    expect(hasRawHtml("<!-- note -->")).toBe(true);
  });

  it("leaves plain markdown, comparisons and code alone", () => {
    expect(hasRawHtml("# Title\n\n**bold** and [a link](https://x.test)")).toBe(
      false,
    );
    expect(hasRawHtml("1 < 2 and 3 > 2")).toBe(false);
    expect(hasRawHtml("Use `<div>` for blocks")).toBe(false);
    expect(hasRawHtml("```html\n<div>x</div>\n```")).toBe(false);
    expect(hasRawHtml("<https://example.com>")).toBe(false);
  });
});
