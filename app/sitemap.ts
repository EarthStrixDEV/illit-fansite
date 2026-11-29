import type { MetadataRoute } from "next";
import { listBlogSlugs } from "@/lib/blog/public-queries";
import { listMemberSlugs } from "@/lib/members/public-queries";
import { absoluteUrl, STATIC_PAGES } from "@/lib/seo";

// Rebuilt at most once an hour, so a member or post published after the build shows up without a redeploy.
export const revalidate = 3600;

/**
 * The static pages plus every published member and blog post, read through the same cached reads the pages use.
 * With no database the lists are empty and only the static pages remain. Albums have no page of their own
 * (they live on /music), so they are not listed.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [members, posts] = await Promise.all([
    listMemberSlugs(),
    listBlogSlugs(),
  ]);
  return [
    ...STATIC_PAGES.map((p) => ({
      url: absoluteUrl(p.path),
      changeFrequency: p.changeFrequency,
      priority: p.priority,
    })),
    ...members.map((slug) => ({
      url: absoluteUrl(`/members/${slug}`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...posts.map((slug) => ({
      url: absoluteUrl(`/blog/${slug}`),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
