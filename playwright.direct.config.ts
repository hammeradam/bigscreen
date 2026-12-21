import { defineConfig } from "@playwright/test";
import { dotnetCommand } from "./scripts/dotnet.mjs";
const phoneDir = process.env.CINESPHERE_PHONE_DIR ?? "dist-phone";
const port = process.env.PLAYWRIGHT_DIRECT_PORT || "9376";
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  outputDir: "test-results/direct",
  testDir: "./tests/direct",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL,
    viewport: { width: 1920, height: 1080 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: dotnetCommand([
      "run",
      "--project",
      "native/direct-tests/Direct.Tests.csproj",
      "--",
      "--serve",
      "dist",
      phoneDir,
      port,
    ]),
    url: baseURL,
    reuseExistingServer: false,
  },
  reporter: "list",
});
