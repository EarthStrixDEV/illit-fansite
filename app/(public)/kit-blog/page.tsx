import { notFound } from "next/navigation";
import { PostView } from "@/components/blog/PostView";
import { tagFromParams } from "@/lib/blog/public-view";
import { BLOG_PAGE_SIZE } from "@/lib/blog/types";
import { PreviewBoard } from "./PreviewBoard";
import {
  sampleCalendar,
  samplePage,
  samplePost,
  sampleTags,
  SAMPLE_MONTH,
  SAMPLE_TODAY,
} from "./sample-data";

export const metadata = { title: "Blog preview", robots: { index: false } };

/**
 * Dev-only preview of /blog and /blog/[slug] with sample posts and a sample loader instead of /api/blog.
 * `?tag=` works as on the real page. `?post=<slug>` shows that sample post's page (`?post=sample-01-era-recap` is
 * the first one). `?empty=1` shows the page with no posts; `?fail=1` makes every load after the first page fail.
 */
export default async function KitBlogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;

  const postSlug = typeof params.post === "string" ? params.post : null;
  if (postSlug) {
    const post = samplePost(postSlug);
    if (!post) notFound();
    return <PostView post={post} />;
  }

  const empty = params.empty === "1";
  const tags = empty ? [] : sampleTags();
  const tag = tagFromParams(params, tags);
  const featured = empty
    ? null
    : (samplePage({ tag: null, q: null, exclude: null, cursor: null, limit: 1 })
        .items[0] ?? null);
  const initial = empty
    ? { items: [], nextCursor: null }
    : samplePage({
        tag,
        q: null,
        exclude: tag || !featured ? null : featured.slug,
        cursor: null,
        limit: BLOG_PAGE_SIZE,
      });
  return (
    <PreviewBoard
      initial={initial}
      tags={tags}
      featured={featured}
      featuredLabel="Today’s post"
      calendar={empty ? { month: SAMPLE_MONTH, days: [] } : sampleCalendar()}
      today={SAMPLE_TODAY}
      initialTag={tag}
      fail={params.fail === "1"}
    />
  );
}
