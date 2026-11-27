/** The blog's tags (design: Era Recap, Trivia, Song Analysis, Fun). Seeded into `tags`; the AI draft picks one of them. */
export const BLOG_TAGS = [
  { slug: "era-recap", name: "Era Recap", color: "#FFE3EE" },
  { slug: "trivia", name: "Trivia", color: "#DCE6FF" },
  { slug: "song-analysis", name: "Song Analysis", color: "#E6FAF4" },
  { slug: "fun", name: "Fun", color: "#FFF6C2" },
] as const;

export type BlogTagSlug = (typeof BLOG_TAGS)[number]["slug"];

export const BLOG_TAG_SLUGS = BLOG_TAGS.map((t) => t.slug) as [
  BlogTagSlug,
  ...BlogTagSlug[],
];

/** Tags an editor adds later have no fixed colour: fall back to a rotating pastel so chips never look unstyled. */
const FALLBACK_COLORS = ["#FFE3EE", "#DCE6FF", "#E6FAF4", "#FFF6C2", "#E9DDFF"];

export function tagColor(slug: string): string {
  const known = BLOG_TAGS.find((t) => t.slug === slug);
  if (known) return known.color;
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

/** Posts per page on /blog and in GET /api/blog (plan: paginate 12). */
export const BLOG_PAGE_SIZE = 12;
