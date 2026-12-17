import { defineConfig } from "@playwright/test";
const port = Number(process.env.PLAYWRIGHT_PORT || "5173");
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  outputDir: "test-results/browser",
  testDir: "./tests/browser",
  fullyParallel: false,
  use: {
    baseURL,
    viewport: { width: 1920, height: 1080 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === "1",
  },
  reporter: "list",
});
