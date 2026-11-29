import { expect, test } from "@playwright/test";
import { open } from "./helpers";

// SEO checks that need a running server: robots.txt, sitemap.xml, per-page tags and the generated share image.
// They run in the `desktop` project only (the viewport does not change any of this).

test.skip(
  ({ isMobile }) => isMobile,
  "SEO output does not depend on the viewport",
);

/** Public pages that this session owns and that must be indexable with a canonical URL and social cards. */
const INDEXABLE = [
  "/",
  "/members",
  "/music",
  "/photo",
  "/blog",
  "/schedule",
  "/about",
] as const;

/** Pages that must carry `noindex`. */
const NOINDEX = [
  "/fan",
  "/auth/sign-in",
  "/auth/sign-up",
  "/kit-home",
  "/kit-admin",
] as const;

// Read through evaluate, not a locator: a locator waits for an element that is meant to be absent (robots on a
// public page) until the test times out.
const meta = (
  page: import("@playwright/test").Page,
  attr: string,
  name: string,
) =>
  page.evaluate(
    ([a, n]) =>
      document.querySelector(`meta[${a}="${n}"]`)?.getAttribute("content") ??
      null,
    [attr, name],
  );

test("robots.txt allows the site and blocks the private areas", async ({
  request,
}) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).toMatch(/User-Agent: \*/i);
  expect(text).toMatch(/Allow: \//);
  for (const path of ["/admin", "/api/", "/auth/", "/kit", "/fan"]) {
    expect(text, `Disallow ${path}`).toContain(`Disallow: ${path}`);
  }
  expect(text).toMatch(/Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/);
});

test("sitemap.xml lists the static pages and none of the private ones", async ({
  request,
}) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => new URL(m[1]).pathname,
  );
  for (const path of [
    "/",
    "/members",
    "/music",
    "/photo",
    "/blog",
    "/schedule",
    "/about",
    "/game",
    "/city",
  ]) {
    expect(locs, path).toContain(path);
  }
  for (const loc of locs) {
    expect(loc).not.toMatch(/^\/(admin|api|auth|kit|fan)/);
  }
});

for (const route of INDEXABLE) {
  test(`${route} has title, description, canonical and social cards`, async ({
    page,
    baseURL,
  }) => {
    await open(page, route);
    const title = await page.title();
    expect(title.length).toBeGreaterThan(3);
    expect(title).toMatch(/unofficial/i);
    const description = await meta(page, "name", "description");
    expect(description?.length ?? 0).toBeGreaterThan(40);
    const canonical = await page
      .locator('link[rel="canonical"]')
      .getAttribute("href");
    // Next prints the origin without a trailing slash for "/".
    expect(canonical?.replace(/\/$/, "")).toBe(
      new URL(route, baseURL).href.replace(/\/$/, ""),
    );
    expect(await meta(page, "property", "og:title")).toBe(title);
    expect(await meta(page, "property", "og:image")).toMatch(/opengraph-image/);
    expect(await meta(page, "name", "twitter:card")).toBe(
      "summary_large_image",
    );
    expect(await meta(page, "name", "robots")).toBeNull();
    // Nothing on the site may claim to be the organisation.
    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    for (const block of jsonLd)
      expect(block).not.toMatch(/"@type"\s*:\s*"Organization"/);
  });
}

for (const route of NOINDEX) {
  test(`${route} is noindex`, async ({ page }) => {
    const res = await open(page, route);
    test.skip(res?.status() === 404, "kit previews are dev-only");
    expect(await meta(page, "name", "robots")).toMatch(/noindex/);
  });
}

test("the default share image is a PNG rendered by next/og", async ({
  request,
}) => {
  const res = await request.get("/opengraph-image");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/png");
  expect((await res.body()).byteLength).toBeGreaterThan(2000);
});
