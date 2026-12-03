// FE-02: Validate public Supabase configuration on production release builds
const sUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const sKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const isMissingSupabase = !sUrl || sUrl.includes("placeholder.supabase.co") || sUrl.includes("your-") || !sKey || sKey.includes("placeholder_anon_key") || sKey.includes("your-");

if (process.env.NODE_ENV === "production" && process.env.STRICT_SUPABASE_CHECK === "true") {
  if (isMissingSupabase) {
    throw new Error(
      "[next.config] Production build failed: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be valid."
    );
  }
} else if (isMissingSupabase) {
  console.warn(
    "[next.config] Warning: NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is missing or configured with placeholder values."
  );
}

import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://anuvaad-fb93.onrender.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://*.supabase.co",
          },
        ],
      },
    ];
  },
  // Proxy API requests to the FastAPI backend to avoid CORS in production.
  // Run this before the frontend catch-all route so API requests reach Render.
  async rewrites() {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    return {
      beforeFiles: [
        {
          source: "/favicon.ico",
          destination: "/icon.svg",
        },
      ],
      afterFiles: [
        {
          // Native Next.js routes (such as /api/auth/callback) take precedence.
          source: "/api/:path*",
          destination: `${API_URL}/api/:path*`,
        },
      ],
    };
  },
  images: {
    remotePatterns: [],
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },
  // Performance & security
  compress: true,          // Brotli/gzip at Next.js layer
  poweredByHeader: false,  // Remove X-Powered-By fingerprinting header
  output: "standalone",  // Enable standalone production build for smaller memory footprint
};

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
});

import withBundleAnalyzer from "@next/bundle-analyzer";

const analyze = withBundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const configWithPWA = withPWA(nextConfig);

export default analyze(configWithPWA);

