import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  env: {
    NEXT_PUBLIC_AMPLIFY_BACKEND_URL:
      process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_URL ||
      process.env.AMPLIFY_BACKEND_URL ||
      '',
    NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
      '',
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
