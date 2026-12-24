import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AWS Amplify sets these for every deployment that has a backend (and `aws amplifygen3 local run`
  // sets them locally). Exposing them here makes them available to browser code. Both values are
  // safe to ship to the browser; row-level security in the database protects the data.
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? "",
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "",
  },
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
