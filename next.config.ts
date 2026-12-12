import type { NextConfig } from "next";

const isGitHubPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: isGitHubPages ? "export" : undefined,
  basePath: isGitHubPages ? "/ichinoseki-kumap" : undefined,
  trailingSlash: isGitHubPages,
};

export default nextConfig;
