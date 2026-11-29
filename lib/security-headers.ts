// Security headers for every response, applied from next.config.ts `headers()`. tests/security/headers.test.ts pins them.
//
// Known trade-off: script-src keeps 'unsafe-inline'. A nonce policy needs a fresh nonce per request, which forces
// every page into dynamic rendering and defeats the ISR the public site relies on. The Next docs' "Without Nonces"
// setup is used instead; the other directives (object-src, base-uri, frame-ancestors, form-action, host-limited
// img/frame/connect sources) still do most of the work. 'unsafe-eval' is development only (React debugging).

/** Vercel Blob public URLs (media.url): images, uploaded models fetched by the 3D loaders, notice images. */
const BLOB_HOST = "https://*.public.blob.vercel-storage.com";
/** Official embeds only, see lib/music/embed.ts: Spotify open.spotify.com/embed, YouTube youtube-nocookie.com/embed. */
const SPOTIFY = "https://open.spotify.com";
const YOUTUBE = "https://www.youtube-nocookie.com";
/** Google Fonts: the stylesheet from googleapis, the font files from gstatic (app/layout.tsx). */
const FONT_CSS = "https://fonts.googleapis.com";
const FONT_FILES = "https://fonts.gstatic.com";

export function contentSecurityPolicy(isDev: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline' ${FONT_CSS}`,
    `img-src 'self' data: blob: ${BLOB_HOST}`,
    `font-src 'self' data: ${FONT_FILES}`,
    // Same-origin API (the Neon Auth client talks to /api/auth, not to Neon directly); Blob and blob:/data: for
    // the glTF loaders in the R3F scenes.
    `connect-src 'self' blob: data: ${BLOB_HOST}`,
    `media-src 'self' blob: ${BLOB_HOST}`,
    `frame-src ${SPOTIFY} ${YOUTUBE}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(
  isDev: boolean,
): { key: string; value: string }[] {
  const headers = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isDev) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    // Old browsers that ignore CSP frame-ancestors.
    { key: "X-Frame-Options", value: "DENY" },
  ];
  // HSTS only in production: on http://localhost it would pin the browser to https for that host.
  if (!isDev)
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  return headers;
}
