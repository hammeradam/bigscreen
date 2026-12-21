import { defineConfig } from "@playwright/test";
const target = process.env.PLAYWRIGHT_BROWSER_TARGET;
const useBundle = target === "bundle";
const port = Number(
  process.env.PLAYWRIGHT_PORT || (useBundle ? "4173" : "5173"),
);
const baseURL = `http://127.0.0.1:${port}`;

// Specs that exercise the app without importing Vite source modules or using
// development-only state. The development shard runs the complementary set.
const bundledSpecs = [
  "app",
  "artwork-color",
  "audio-tracks",
  "browse",
  "cast-showcase",
  "catalog-skeleton",
  "cleaner-viewing",
  "cover-prefetch",
  "details-requests",
  "developer-menu",
  "direct-cursor",
  "external-focus",
  "external-intent",
  "page-transition",
  "playback-regressions",
  "player-return",
  "providers",
  "scroll-navigation",
  "search-discovery",
  "shared-page-transition",
  "stream-expiry",
  "stream-handoff",
  "stream-subtitles",
  "title-logo",
  "ui-refinement",
  "vidy-handoff",
  "vidy-startup",
].map((name) => `**/${name}.spec.ts`);

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  outputDir: useBundle ? "test-results/browser-bundle" : "test-results/browser",
  testDir: "./tests/browser",
  testMatch: useBundle ? bundledSpecs : undefined,
  testIgnore: target === "dev" ? bundledSpecs : undefined,
  fullyParallel: false,
  use: {
    baseURL,
    viewport: { width: 1920, height: 1080 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run ${useBundle ? "preview" : "dev"} -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === "1",
  },
  reporter: "list",
});
