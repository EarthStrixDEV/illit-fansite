import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Vercel Blob public URLs (media.url).
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
    ],
  },
};

export default nextConfig;
