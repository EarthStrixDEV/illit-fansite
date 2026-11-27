// Shared by the Markdown component (ids on headings) and by pages that build a table of contents.

/** `Hello, World!` becomes `hello-world`. Keeps letters and numbers of any script (Thai, Korean, Japanese). */
export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "") // \p{M}: vowel and tone marks in Thai, Hangul jamo, etc.
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-") || "section"
  );
}

/** Hands out unique ids in document order: `intro`, `intro-1`, `intro-2`. */
export function createIdAllocator() {
  const seen = new Map<string, number>();
  return (text: string): string => {
    const base = slugify(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

export type Heading = { level: 2 | 3; text: string; id: string };

/** The `##` and `###` headings of a markdown string, in order, outside code fences, with the ids Markdown gives them. */
export function extractHeadings(markdown: string): Heading[] {
  const nextId = createIdAllocator();
  const headings: Heading[] = [];
  let fence: string | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      fence =
        fence === null
          ? fenceMatch[1][0]
          : fence === fenceMatch[1][0]
            ? null
            : fence;
      continue;
    }
    if (fence) continue;
    const m = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    // A body `#` is shown as an h2 (the page owns the h1), so it takes the same id rules as `##`.
    const text = m[2].replace(/[*_`[\]]/g, "");
    const id = nextId(text);
    if (m[1].length >= 2)
      headings.push({ level: m[1].length as 2 | 3, text, id });
  }
  return headings;
}
