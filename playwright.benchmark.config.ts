import { defineConfig } from "@playwright/test";
import browser from "./playwright.config";

export default defineConfig({
  ...browser,
  testDir: "./tests/benchmarks",
  outputDir: "test-results/benchmarks",
  // Measurements should not compete with other browser workers.
  workers: 1,
});
