// Shared SEO helpers: the site origin, one place that builds a page's metadata, and the static page list for the sitemap.
// The site name comes from Settings (`getPublicSettings`), so renaming the site renames every title.
import type { Metadata } from "next";
import { homeTitle } from "@/lib/home/view";
import { getPublicSettings } from "@/lib/settings/public";

const FALLBACK_ORIGIN = "http://localhost:3000";

/** The public origin from NEXT_PUBLIC_SITE_URL; a missing or invalid value falls back to localhost. */
export function siteOrigin(): URL {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL || FALLBACK_ORIGIN);
  } catch {
    return new URL(FALLBACK_ORIGIN);
  }
}

/** An absolute URL on the site for a path such as `/members/yunah`. */
export const absoluteUrl = (path: string): string =>
  new URL(path, siteOrigin()).href;

/** The site name as shown in titles. It always says "unofficial", whatever the CMS value is. */
export const siteTitle = homeTitle;

export type PageMeta = {
  /** Page title without the site name; the site name is appended. `null` gives the site name alone (Home). */
  title: string | null;
  description: string;
  /** Path on this site, used for the canonical URL. */
  path: string;
  type?: "website" | "article";
  /** ISO time, for articles. */
  publishedTime?: string;
  /**
   * The share image. Default is the site-wide `/opengraph-image` (gradient and text); it is named here because a
   * page's own `openGraph` object replaces the file-based image Next would otherwise inherit from the root.
   * Pass a licensed, public photo URL to use that instead, or `"file"` when an `opengraph-image` file sits next
   * to the page: Next then adds the image itself, under its hashed production URL (writing that URL by hand 404s).
   */
  image?: { url: string; alt: string } | "file";
  /** Keep the page out of search results (login-gated and preview pages). */
  noindex?: boolean;
};

/**
 * Title, description, canonical, Open Graph and Twitter card for one page.
 * A page's `openGraph` replaces the layout's wholesale, so everything it needs is set here.
 */
export async function pageMetadata(page: PageMeta): Promise<Metadata> {
  const { site_name } = await getPublicSettings();
  const name = siteTitle(site_name);
  const title = page.title ? `${page.title} | ${name}` : name;
  const image =
    page.image ??
    ({
      url: "/opengraph-image",
      alt: "Unofficial fan site for ILLIT",
    } as const);
  // With "file" the `images` key must be absent, not undefined: Next only adds the file's image when the key is missing.
  const images =
    image === "file" ? {} : { images: [{ url: image.url, alt: image.alt }] };
  return {
    title,
    description: page.description,
    alternates: { canonical: page.path },
    robots: page.noindex ? { index: false, follow: false } : undefined,
    openGraph: {
      type: page.type ?? "website",
      title,
      description: page.description,
      url: page.path,
      siteName: name,
      locale: "en_US",
      publishedTime: page.publishedTime,
      ...images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: page.description,
      ...images,
    },
  };
}

/** The public pages with no database parameter, for the sitemap. Game and City are listed here too. */
export const STATIC_PAGES: ReadonlyArray<{
  path: string;
  changeFrequency: "daily" | "weekly" | "monthly";
  priority: number;
}> = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/members", changeFrequency: "monthly", priority: 0.9 },
  { path: "/music", changeFrequency: "weekly", priority: 0.9 },
  { path: "/photo", changeFrequency: "weekly", priority: 0.7 },
  { path: "/blog", changeFrequency: "daily", priority: 0.8 },
  { path: "/schedule", changeFrequency: "weekly", priority: 0.8 },
  { path: "/game", changeFrequency: "monthly", priority: 0.5 },
  { path: "/city", changeFrequency: "monthly", priority: 0.5 },
  { path: "/about", changeFrequency: "monthly", priority: 0.6 },
];
