import type { Metadata } from "next";
import { BlogBoard } from "@/components/blog/BlogBoard";
import {
  getBlogCalendar,
  getBlogTags,
  getFirstBlogPage,
} from "@/lib/blog/public-queries";
import { dayOf, monthOf, tagFromParams } from "@/lib/blog/public-view";
import { BLOG_PAGE_SIZE } from "@/lib/blog/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: "Blog",
    path: "/blog",
    description:
      "A daily fan blog about ILLIT: recaps, trivia and listening guides. Posts marked AI are written by AI. Fan content, not official. An unofficial fan site.",
  });
}

/**
 * The reads are cached and tagged (a post save refreshes them); `searchParams` picks the tag, so the HTML itself is
 * rendered per request from that cached data. Search and "Load more" go through GET /api/blog.
 */
export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const now = new Date();
  const month = monthOf(now);
  const [tags, latest, calendar] = await Promise.all([
    getBlogTags(),
    getFirstBlogPage(null, null, 1),
    getBlogCalendar(month),
  ]);
  const featured = latest.items[0] ?? null;
  const tag = tagFromParams(params, tags);
  // The newest post is shown above the grid, so the unfiltered grid starts after it.
  const initial = await getFirstBlogPage(
    tag,
    tag || !featured ? null : featured.slug,
    BLOG_PAGE_SIZE,
  );
  const today = dayOf(now);
  return (
    <BlogBoard
      initial={initial}
      tags={tags}
      featured={featured}
      featuredLabel={
        featured?.publishedAt.startsWith(today) ? "Today’s post" : "Latest post"
      }
      calendar={calendar.month ? calendar : { month, days: [] }}
      today={today}
      initialTag={tag}
    />
  );
}
