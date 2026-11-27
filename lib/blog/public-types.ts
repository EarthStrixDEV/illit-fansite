// Plain, JSON-safe data for the public /blog pages and /api/blog. No Date objects: the cached read stores JSON.

/** A cover image from licensed media, with the credit that must be shown next to it. */
export type BlogCover = {
  /** http(s) URL of the image. */
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  credit: string;
  /** http(s) link to where the image came from, or null. */
  sourceUrl: string | null;
};

export type BlogTagRef = { slug: string; name: string };

/** A post as the list, the sidebar and the related-posts strip show it. */
export type BlogCard = {
  slug: string;
  title: string;
  /** The saved excerpt, else the start of the body; empty when the post has no text. */
  excerpt: string;
  /** UTC with microseconds (`2026-10-18T06:00:00.000000Z`); also the sort key of the list cursor. */
  publishedAt: string;
  readMinutes: number;
  /** True only for `source = 'ai'`: these (and only these) carry the AI badge. */
  isAi: boolean;
  cover: BlogCover | null;
  tags: BlogTagRef[];
};

/** The /api/blog response. `nextCursor` is null on the last page. */
export type BlogPage = { items: BlogCard[]; nextCursor: string | null };

/** A tag that has published posts, with how many. */
export type BlogTagCount = BlogTagRef & { count: number };

/** One calendar day that has a post: the newest post of that day. */
export type BlogCalendarDay = {
  /** `YYYY-MM-DD` (UTC). */
  date: string;
  slug: string;
  title: string;
};

export type BlogCalendar = {
  /** `YYYY-MM` (UTC). */
  month: string;
  days: BlogCalendarDay[];
};

export type BlogNeighbour = {
  slug: string;
  title: string;
  publishedAt: string;
};

export type BlogMemberRef = { slug: string; stageName: string };

/** One published post with everything its page shows. */
export type BlogPost = BlogCard & {
  bodyMd: string;
  /** The published member this post is about, or null. */
  member: BlogMemberRef | null;
  /** The post published just before this one. */
  prev: BlogNeighbour | null;
  /** The post published just after this one. */
  next: BlogNeighbour | null;
  related: BlogCard[];
};

export type BlogQuery = {
  tag: string | null;
  q: string | null;
  /** Slug of a post to leave out (the featured one the page shows above the grid). */
  exclude: string | null;
  cursor: string | null;
  limit: number;
};

/** How the board loads more posts. The site uses /api/blog; the dev preview passes a sample loader. */
export type BlogFetcher = (query: BlogQuery) => Promise<BlogPage>;
