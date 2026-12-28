import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "github-readme-stats.vercel.app" },
      { protocol: "https", hostname: "ghchart.rshah.org" },
      { protocol: "https", hostname: "images.unsplash.com" },
      // Testimonial avatars uploaded to S3 (bucket.s3.region.amazonaws.com/avatars/...)
      { protocol: "https", hostname: "*.s3.*.amazonaws.com", pathname: "/avatars/**" },
    ],
  },
};

export default nextConfig;
