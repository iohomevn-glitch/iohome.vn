import type { NextConfig } from "next";
import packageJson from "./package.json";

const buildSha = (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7);

const nextConfig: NextConfig = {
  serverExternalPackages: ["unpdf"],
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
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
