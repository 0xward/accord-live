import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel manages Next.js output natively; keep standalone output for Cloud Run / container builds
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
