import { defineConfig } from "vitest/config";

// Playwright specs live in e2e/ and must never be collected here.
export default defineConfig({
  test: {
    // Both build suites run astro in this directory, which shares one build cache.
    fileParallelism: false,
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    testTimeout: 120_000,
    // The build suites run a full astro build in beforeAll, which takes longer than the 10s
    // hook default on a slower or busier machine.
    hookTimeout: 120_000,
  },
});
