"use client";

import { useEffect, useState } from "react";
import type { Heading } from "@/lib/markdown";
import "@/styles/blog-public.css";

/**
 * "On this page": links to the `##` and `###` headings of a post. The heading in view is marked
 * `aria-current="location"`. The ids come from `extractHeadings`, the same allocator `Markdown` uses on the page.
 */
export function PostToc({ headings }: { headings: Heading[] }) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const els = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;
    const inView = new Set<string>();
    // A heading counts as current from the top of the page until it scrolls past the upper third.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inView.add(entry.target.id);
          else inView.delete(entry.target.id);
        }
        const current = headings.find((h) => inView.has(h.id));
        if (current) setActive(current.id);
      },
      { rootMargin: "-80px 0px -66% 0px" },
    );
    for (const el of els) observer.observe(el);
    return () => observer.disconnect();
  }, [headings]);

  return (
    <nav aria-label="On this page" className="blog-toc">
      <ul className="m-0 list-none p-0">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              data-level={h.level}
              aria-current={active === h.id ? "location" : undefined}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
