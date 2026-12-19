import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.UR_NEXT_DIST_DIR || ".next",
  async headers() {
    return [{ source: "/viewport-lab.html", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }];
  },
  devIndicators: false,
  transpilePackages: ["@ur/engine", "@ur/ai"],
};

export default nextConfig;
