import { defineConfig } from "@playwright/test";
import { dotnetCommand } from "./scripts/dotnet.mjs";
const phoneDir = process.env.CINESPHERE_PHONE_DIR ?? "dist-phone";
export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  outputDir: "test-results/direct",
  testDir: "./tests/direct",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:9376",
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
      "9376",
    ]),
    url: "http://127.0.0.1:9376/",
    reuseExistingServer: false,
  },
  reporter: "list",
});
