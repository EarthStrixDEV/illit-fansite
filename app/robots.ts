import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// The public site is open. Admin, APIs, sign-in, the UI-kit previews and the login-gated Fan Club pages are not.
// (The same pages also carry a `noindex` meta tag; robots.txt only stops the crawl.)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Prefix rules: "/kit" also covers /kit-members, /kit-admin and the other previews.
      disallow: ["/admin", "/api/", "/auth/", "/kit", "/fan"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
