import { defineConfig } from "vitest/config";

// Unit tests run in node; *.costura.test.ts need the embedded database (npm run test:costura gives EMBEDDED_DB_URL)
// and skip themselves without it.
export default defineConfig({
  test: {
    environment: "node",
    // The seam files share one database: one file at a time, so a worker of one never takes another's job.
    fileParallelism: false,
    include: ["src/**/*.test.ts", "worker/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
