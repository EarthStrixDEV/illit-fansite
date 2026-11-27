import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "@/components/ui/Markdown";
import { extractHeadings, slugify } from "@/lib/markdown";

const html = (md: string) => renderToStaticMarkup(<Markdown>{md}</Markdown>);

describe("Markdown", () => {
  it("renders basic markdown and GFM tables", () => {
    const out = html(
      "Hello **world**\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |",
    );
    expect(out).toContain("<strong>world</strong>");
    expect(out).toContain("<li>one</li>");
    expect(out).toContain("<table>");
    expect(out).toContain('class="prose-illit"');
  });

  it("never renders raw HTML: scripts and handlers come out as text", () => {
    const out = html(
      '<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n<b onclick="x()">bold</b>',
    );
    expect(out).not.toContain("<script");
    // The markup is escaped, so it is visible text and not an element.
    expect(out).toContain("&lt;img");
    expect(out).toContain("&lt;script&gt;");
    expect(out).not.toContain("<img");
    expect(out).not.toMatch(/<b[ >]/);
  });

  it("drops javascript: links and opens external links safely", () => {
    expect(html("[bad](javascript:alert(1))")).not.toContain("javascript:");
    const ext = html("[site](https://example.com/a)");
    expect(ext).toContain('href="https://example.com/a"');
    expect(ext).toContain('rel="noopener noreferrer"');
    expect(ext).toContain('target="_blank"');
  });

  it("keeps internal and anchor links on the page and refuses protocol-relative ones as internal", () => {
    expect(html("[music](/music)")).toContain('href="/music"');
    expect(html("[top](#top)")).toContain('href="#top"');
    const proto = html("[x](//evil.example.com)");
    expect(proto).toContain('rel="noopener noreferrer"');
  });

  it("shows the body # as an h2 and gives headings unique ids", () => {
    const out = html("# Title\n\n## Intro\n\n## Intro\n\n### Detail");
    expect(out).toContain('<h2 id="title">Title</h2>');
    expect(out).toContain('<h2 id="intro">Intro</h2>');
    expect(out).toContain('<h2 id="intro-1">Intro</h2>');
    expect(out).toContain('<h3 id="detail">Detail</h3>');
    expect(out).not.toContain("<h1");
  });

  it("lazy-loads images with their alt text", () => {
    expect(html("![A photo](https://example.com/p.jpg)")).toContain(
      'alt="A photo" loading="lazy"',
    );
  });
});

describe("headings", () => {
  it("slugifies text of any script", () => {
    expect(slugify("Hello, World!")).toBe("hello-world");
    expect(slugify("  Era   recap  ")).toBe("era-recap");
    expect(slugify("เกี่ยวกับเรา")).toBe("เกี่ยวกับเรา");
    expect(slugify("!!!")).toBe("section");
  });

  it("extracts ## and ### headings with the ids Markdown renders, skipping code fences", () => {
    const md = [
      "# Title",
      "",
      "## Intro",
      "text",
      "```",
      "## not a heading",
      "```",
      "### Detail",
      "## Intro",
    ].join("\n");
    expect(extractHeadings(md)).toEqual([
      { level: 2, text: "Intro", id: "intro" },
      { level: 3, text: "Detail", id: "detail" },
      { level: 2, text: "Intro", id: "intro-1" },
    ]);
    const rendered = html(md);
    for (const h of extractHeadings(md))
      expect(rendered).toContain(`id="${h.id}"`);
  });
});
