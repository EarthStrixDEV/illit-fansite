import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import { contentSecurityPolicy, securityHeaders } from "@/lib/security-headers";

const directive = (csp: string, name: string) =>
  csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d === name || d.startsWith(`${name} `));

describe("Content-Security-Policy", () => {
  const prod = contentSecurityPolicy(false);
  const dev = contentSecurityPolicy(true);

  it("locks down the base directives", () => {
    expect(directive(prod, "default-src")).toBe("default-src 'self'");
    expect(directive(prod, "object-src")).toBe("object-src 'none'");
    expect(directive(prod, "base-uri")).toBe("base-uri 'self'");
    expect(directive(prod, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(prod, "form-action")).toBe("form-action 'self'");
  });

  it("scripts: inline allowed (no nonces, to keep ISR), eval only in development", () => {
    expect(directive(prod, "script-src")).toBe(
      "script-src 'self' 'unsafe-inline'",
    );
    expect(directive(dev, "script-src")).toBe(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    );
    expect(prod).not.toContain("unsafe-eval");
  });

  it("images: self, data, blob and the Vercel Blob host only", () => {
    expect(directive(prod, "img-src")).toBe(
      "img-src 'self' data: blob: https://*.public.blob.vercel-storage.com",
    );
  });

  it("frames: exactly the official Spotify and YouTube embeds", () => {
    expect(directive(prod, "frame-src")).toBe(
      "frame-src https://open.spotify.com https://www.youtube-nocookie.com",
    );
  });

  it("fonts and styles allow Google Fonts", () => {
    expect(directive(prod, "style-src")).toContain(
      "https://fonts.googleapis.com",
    );
    expect(directive(prod, "font-src")).toContain("https://fonts.gstatic.com");
  });

  it("allows blob: workers and blob/data fetches for the 3D scenes", () => {
    expect(directive(prod, "worker-src")).toBe("worker-src 'self' blob:");
    expect(directive(prod, "connect-src")).toContain("blob:");
    expect(directive(prod, "connect-src")).toContain(
      "https://*.public.blob.vercel-storage.com",
    );
  });

  it("no wildcard sources", () => {
    expect(prod).not.toMatch(/\s\*[\s;]|\s\*$/);
    expect(prod).not.toMatch(/\bhttps:(\s|;|$)/);
  });

  it("upgrades insecure requests in production only", () => {
    expect(prod).toContain("upgrade-insecure-requests");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });
});

describe("security headers", () => {
  const map = (dev: boolean) =>
    Object.fromEntries(securityHeaders(dev).map((h) => [h.key, h.value]));

  it("sets the fixed headers", () => {
    const h = map(false);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(h["X-Frame-Options"]).toBe("DENY");
  });

  it("HSTS in production, not in development", () => {
    expect(map(false)["Strict-Transport-Security"]).toMatch(/^max-age=\d{7,}/);
    expect(map(true)["Strict-Transport-Security"]).toBeUndefined();
  });

  it("next.config.ts applies them to every path", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === "/(.*)");
    expect(all?.headers.map((h) => h.key)).toContain("Content-Security-Policy");
    expect(all?.headers.map((h) => h.key)).toContain("X-Content-Type-Options");
  });
});
