import type { NextConfig } from "next";

// Types are the native TypeScript 7's (npm run typecheck in the CI's checar job), so the build does not check them;
// Next 16 runs no lint in the build either (docs/PLANO.md 4.8).
const config: NextConfig = {
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  reactStrictMode: true,
  // One 404 for every address no route has, with the site's look and its way back (parity SP-009): the app has three
  // root layouts, so the global one draws its own document.
  experimental: { globalNotFound: true },
  // The epoch of this build, written into the keys of the site's cached reads (domains/site/queries.ts): the data
  // cache outlives a build, and an entry an operator's change left stale would be baked into the next build's pages.
  env: { SITE_CACHE_EPOCH: String(Date.now()) },
  // The commit is the deployment's id (docs/PLANO.md F9), so the Vercel's Skew Protection keeps a page that was open
  // before a delivery talking to the version that drew it.
  deploymentId: process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || undefined,
};

export default config;
