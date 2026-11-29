import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostView } from "@/components/blog/PostView";
import { getBlogPost, listBlogSlugs } from "@/lib/blog/public-queries";
import { isBlogSlug } from "@/lib/blog/public-view";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

// A post published after the build is rendered on its first request, then cached like the rest.
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listBlogSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = isBlogSlug(slug) ? await getBlogPost(slug) : null;
  if (!post)
    return pageMetadata({
      title: "Post not found",
      path: "/blog",
      description: "This blog post does not exist.",
      noindex: true,
    });
  const note = post.isAi ? " Written by AI. Fan content, not official." : "";
  return pageMetadata({
    title: post.title,
    path: `/blog/${slug}`,
    description:
      `${post.excerpt}${note}`.trim() ||
      "A fan blog post about ILLIT. An unofficial fan site.",
    type: "article",
    publishedTime: post.publishedAt,
    // The cover is licensed media (RLS hides the rest); without one, the generated gradient-and-title card is used.
    image: post.cover
      ? { url: post.cover.url, alt: post.cover.alt }
      : "file",
  });
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  if (!isBlogSlug(slug)) notFound();
  const post = await getBlogPost(slug);
  if (!post) notFound();
  return <PostView post={post} />;
}
