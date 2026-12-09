import type { NextConfig } from "next";

// Types are the native TypeScript 7's (npm run typecheck in the CI's checar job), so the build does not check them;
// Next 16 runs no lint in the build either (docs/PLANO.md 4.8).
const config: NextConfig = {
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default config;
