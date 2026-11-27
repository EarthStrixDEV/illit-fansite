import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostView } from "@/components/blog/PostView";
import { getBlogPost, listBlogSlugs } from "@/lib/blog/public-queries";
import { isBlogSlug } from "@/lib/blog/public-view";

type Props = { params: Promise<{ slug: string }> };

// A post published after the build is rendered on its first request, then cached like the rest.
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listBlogSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = isBlogSlug(slug) ? await getBlogPost(slug) : null;
  if (!post) return { title: "Post not found | ILLIT Fan Site (unofficial)" };
  const note = post.isAi ? " Written by AI. Fan content, not official." : "";
  return {
    title: `${post.title} | ILLIT Fan Site (unofficial)`,
    description: `${post.excerpt}${note}`.trim() || undefined,
    openGraph: {
      type: "article",
      title: post.title,
      publishedTime: post.publishedAt,
      images: post.cover ? [{ url: post.cover.url }] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  if (!isBlogSlug(slug)) notFound();
  const post = await getBlogPost(slug);
  if (!post) notFound();
  return <PostView post={post} />;
}
