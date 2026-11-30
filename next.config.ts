import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  // `ws` is the WebSocket the Neon driver uses on Node. Bundled, its optional native helper breaks
  // ("bufferUtil.mask is not a function") and every database read answers 500; loaded from node_modules it works.
  serverExternalPackages: ["ws", "bufferutil", "utf-8-validate"],
  images: {
    // Vercel Blob public URLs (media.url).
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
    ],
  },
  // CSP and the other security headers: lib/security-headers.ts.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders(process.env.NODE_ENV === "development"),
      },
    ];
  },
};

export default nextConfig;
