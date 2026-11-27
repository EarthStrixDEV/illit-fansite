// Sample data for the dev-only /kit-blog preview. The first nine titles follow the IllitBlog artboard (two of them lost
// the numbers the artboard puts in them) and the four tags are the artboard's; the rest is invented for the preview. Nothing here is real post content: every excerpt and
// body is neutral placeholder text that states no facts about the group and quotes no member. The covers are inline
// SVG gradients, the credit is "Sample credit", and the dates are placeholders in a fixed sample month.
import type {
  BlogCalendar,
  BlogCard,
  BlogCover,
  BlogPage,
  BlogPost,
  BlogQuery,
  BlogTagCount,
  BlogTagRef,
} from "@/lib/blog/public-types";
import { BLOG_TAGS } from "@/lib/blog/types";

/** The sample month and "today" (the artboard shows October 2026, with the 18th as today). */
export const SAMPLE_MONTH = "2026-10";
export const SAMPLE_TODAY = "2026-10-18";

const tag = (slug: string): BlogTagRef => {
  const found = BLOG_TAGS.find((t) => t.slug === slug)!;
  return { slug: found.slug, name: found.name };
};

type Seed = {
  title: string;
  tag: string;
  read: number;
  colors: [string, string];
};

const SEEDS: Seed[] = [
  { title: "Era recap: Super Real Me to Mamihlapinatapai", tag: "era-recap", read: 5, colors: ["#FF8CC0", "#4D7CFF"] },
  { title: "From R U Next? to ILLIT", tag: "trivia", read: 4, colors: ["#FFE66D", "#8BE8D4"] },
  { title: "Press Start 2026: every stop", tag: "fun", read: 3, colors: ["#B8C8FF", "#FF4F9A"] },
  { title: "Listening guide: “Magnetic”", tag: "song-analysis", read: 6, colors: ["#FF8CC0", "#FF4F9A"] },
  { title: "ILLIT in Japan: the singles so far", tag: "fun", read: 3, colors: ["#FFD9A8", "#E0C4FF"] },
  { title: "Where the members trained", tag: "trivia", read: 4, colors: ["#A8EBD9", "#B8C8FF"] },
  { title: "“Not Cute Anymore”: the single album", tag: "song-analysis", read: 5, colors: ["#1E1B3A", "#4D7CFF"] },
  { title: "The tours so far", tag: "era-recap", read: 4, colors: ["#FFE66D", "#FF8CC0"] },
  { title: "Collabs so far", tag: "fun", read: 3, colors: ["#1E1B3A", "#FF4F9A"] },
  { title: "Sample note 10: a short recap", tag: "era-recap", read: 2, colors: ["#FF8CC0", "#B8C8FF"] },
  { title: "Sample note 11: a listening guide", tag: "song-analysis", read: 4, colors: ["#8BE8D4", "#4D7CFF"] },
  { title: "Sample note 12: a trivia round", tag: "trivia", read: 3, colors: ["#FFF6C2", "#FF8CC0"] },
  { title: "Sample note 13: something fun", tag: "fun", read: 2, colors: ["#E0C4FF", "#FFE66D"] },
  { title: "Sample note 14: another recap", tag: "era-recap", read: 5, colors: ["#4D7CFF", "#8BE8D4"] },
  { title: "Sample note 15: another listening guide", tag: "song-analysis", read: 6, colors: ["#FF4F9A", "#FFE66D"] },
  { title: "Sample note 16: another trivia round", tag: "trivia", read: 3, colors: ["#B8C8FF", "#FFE3EE"] },
  { title: "Sample note 17: more fun", tag: "fun", read: 2, colors: ["#FFD9A8", "#8BE8D4"] },
  { title: "Sample note 18: the oldest sample", tag: "era-recap", read: 4, colors: ["#1E1B3A", "#8BE8D4"] },
]; // prettier-ignore

/** An inline SVG gradient standing in for a cover. */
function sampleSvg([a, b]: [string, string]): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><circle cx="1240" cy="260" r="150" fill="#fff" fill-opacity=".35"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const slugOf = (seed: Seed, i: number) =>
  `sample-${String(i + 1).padStart(2, "0")}-${seed.tag}`;

/** Every third sample has a cover, so the grid shows both covers and gradients. */
function coverOf(seed: Seed, i: number): BlogCover | null {
  if (i % 3 !== 0) return null;
  return {
    url: sampleSvg(seed.colors),
    alt: `Sample cover for ${seed.title}`,
    width: 1600,
    height: 900,
    credit: "Sample credit",
    sourceUrl: "https://example.com/sample-cover",
  };
}

const publishedAt = (i: number) =>
  `${SAMPLE_MONTH}-${String(18 - i).padStart(2, "0")}T06:00:00.000000Z`;

const EXCERPT =
  "Sample excerpt for the preview. Real posts are written by AI from the data this site already shows.";

/** Every post the preview knows, newest first. All of them are AI posts except every fifth, to show both cases. */
export function sampleCards(): BlogCard[] {
  return SEEDS.map((seed, i) => ({
    slug: slugOf(seed, i),
    title: seed.title,
    excerpt: EXCERPT,
    publishedAt: publishedAt(i),
    readMinutes: seed.read,
    isAi: i % 5 !== 4,
    cover: coverOf(seed, i),
    tags: [tag(seed.tag)],
  }));
}

export function sampleTags(): BlogTagCount[] {
  const cards = sampleCards();
  return BLOG_TAGS.map((t) => ({
    slug: t.slug,
    name: t.name,
    count: cards.filter((c) => c.tags.some((x) => x.slug === t.slug)).length,
  })).sort((a, b) => a.name.localeCompare(b.name));
}

export function sampleCalendar(): BlogCalendar {
  return {
    month: SAMPLE_MONTH,
    days: sampleCards().map((c) => ({
      date: c.publishedAt.slice(0, 10),
      slug: c.slug,
      title: c.title,
    })),
  };
}

/** The same filtering and paging as GET /api/blog, over the samples. The cursor is just an offset. */
export function samplePage(query: BlogQuery): BlogPage {
  const q = query.q?.toLowerCase() ?? null;
  const matches = sampleCards().filter(
    (c) =>
      (!query.tag || c.tags.some((t) => t.slug === query.tag)) &&
      (!q || `${c.title} ${c.excerpt}`.toLowerCase().includes(q)) &&
      c.slug !== query.exclude,
  );
  const start = query.cursor ? Number(query.cursor) || 0 : 0;
  const end = start + query.limit;
  return {
    items: matches.slice(start, end),
    nextCursor: end < matches.length ? String(end) : null,
  };
}

const BODY = `## What this note covers

Sample paragraph for the preview. It has no facts in it; it only shows how a post reads at 720px wide with a line height of 1.8, so you can judge the rhythm of the text, the spacing between paragraphs and the weight of the headings.

A second paragraph with a [link to the blog](/blog) and some **bold text** and *emphasis*, to check the link and inline styles.

## A list and a quote

- A first sample point.
- A second sample point, a little longer than the first so the line wraps on a narrow phone screen.
- A third sample point.

> A sample block quote. It is placeholder text, not a quote from anyone.

### A smaller heading

More sample text under a third-level heading. The contents on the right lists this heading too.

1. First numbered step.
2. Second numbered step.

## Where the facts come from

Sample closing section. Real AI posts only use facts that are already on this site, and members are never quoted.
`;

/** A full sample post for ?post=slug, with neighbours and related posts taken from the samples. */
export function samplePost(slug: string): BlogPost | null {
  const cards = sampleCards();
  const i = cards.findIndex((c) => c.slug === slug);
  if (i < 0) return null;
  const card = cards[i];
  const nb = (c: BlogCard | undefined) =>
    c ? { slug: c.slug, title: c.title, publishedAt: c.publishedAt } : null;
  const sameTag = cards.filter(
    (c) => c.slug !== slug && c.tags[0].slug === card.tags[0].slug,
  );
  const others = cards.filter(
    (c) => c.slug !== slug && c.tags[0].slug !== card.tags[0].slug,
  );
  return {
    ...card,
    bodyMd: BODY,
    member: null,
    prev: nb(cards[i + 1]),
    next: nb(cards[i - 1]),
    related: [...sameTag, ...others].slice(0, 3),
  };
}
