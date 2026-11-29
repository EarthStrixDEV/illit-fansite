import { getBlogPost } from "@/lib/blog/public-queries";
import { isBlogSlug } from "@/lib/blog/public-view";
import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/lib/seo-og";
import { siteTitle } from "@/lib/seo";
import { getPublicSettings } from "@/lib/settings/public";

export const alt = "Blog post";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

// Title on a gradient card. Used when the post has no licensed cover (the page passes its cover instead when it has one).
export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [post, { site_name }] = await Promise.all([
    isBlogSlug(slug) ? getBlogPost(slug) : null,
    getPublicSettings(),
  ]);
  return renderOgCard(
    {
      eyebrow: post?.isAi ? "Blog · written by AI" : "Blog",
      title: post?.title ?? "Blog",
      subtitle: post?.excerpt ?? null,
    },
    siteTitle(site_name),
  );
}
