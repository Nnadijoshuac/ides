import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // The share image reads Inter from disk, so ship the font files with that route.
  outputFileTracingIncludes: { "/api/og": ["./assets/fonts/*.ttf"] },
};

export default config;
