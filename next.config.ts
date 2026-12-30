import type { NextConfig } from "next";

const buildSha = (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7);

const nextConfig: NextConfig = {
  serverExternalPackages: ["unpdf"],
  env: {
    NEXT_PUBLIC_BUILD_SHA: buildSha,
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
};

export default nextConfig;
