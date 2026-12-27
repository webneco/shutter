import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // A preview has no Sarvam key of its own, so its talks go through the live site.
  async rewrites() {
    if (process.env.VERCEL_ENV !== "preview") return [];
    return { beforeFiles: [{ source: "/api/:path*", destination: "https://shutter-dukaan.vercel.app/api/:path*" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      { source: "/3d/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
