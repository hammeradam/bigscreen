import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("phone diagnoses live playback, filters errors, exports safely and stops refresh on exit", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.clock.install();
  await page.addInitScript(() =>
    localStorage.setItem("cinesphere-session", "private-token"),
  );
  await page.route("**/api/events", (route) => route.fulfill({ json: {} }));
  let tvMode = "app";
  let hasPlayback = true;
  await page.route("**/api/state", (route) =>
    route.fulfill({
      json: {
        protocolVersion: 5,
        hostRevision: 0,
        mode: tvMode,
        title: "Test film",
        fields: [],
        playback: hasPlayback
          ? { playing: true, time: 25, duration: 100, muted: false }
          : null,
      },
    }),
  );
  let samples = 0;
  let metricsOffset = 0;
  let stage = "VideoDecoded";
  await page.route("**/api/diagnostics", async (route) => {
    samples++;
    const now = await page.evaluate(() => Date.now());
    const at = new Date(now).toISOString();
    return route.fulfill({
      json: {
        current: {
          events: [{ at, stage: "startup" }],
          playback: {
            latest: {
              at,
              metricsAt: new Date(now - metricsOffset).toISOString(),
              stage,
              provider: "vidy",
              transport: "hls-fmp4",
              width: 3840,
              height: 1600,
              position: 25,
              duration: 100,
              decodedFrames: 100,
              presentedFrames: 90,
            },
            history: [
              {
                at,
                stage: "CaptureRejected",
                provider: "vidy",
                url: "private-url",
              },
            ],
          },
        },
        token: "private-token",
      },
    });
  });
  await page.goto("/");
  await expect(page.locator("#connection")).toHaveText("Connected to your TV");
  await page.getByRole("button", { name: "Diagnostics", exact: true }).click();
  await expect(page.getByText("3840 × 1600", { exact: true })).toBeVisible();
  await expect(page.getByText("Live", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("startup", { exact: true })).toBeVisible();
  await page.getByLabel("Errors only").check();
  await expect(page.getByText("startup", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("CaptureRejected", { exact: true }),
  ).toBeVisible();
  metricsOffset = 30000;
  await page.clock.runFor(2000);
  await expect(page.getByText(/Stale · 3[0-9]s old/)).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const download = await downloadPromise;
  const content = await readFile((await download.path())!, "utf8");
  expect(content).not.toMatch(/private-token|private-url/);
  expect(JSON.parse(content).tv.latest.width).toBe(3840);
  expect(JSON.parse(content).stale).toBe(true);
  metricsOffset = 0;
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const hiddenSamples = samples;
  await page.clock.runFor(2400);
  expect(samples).toBe(hiddenSamples);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => samples).toBeGreaterThan(hiddenSamples);
  stage = "Released";
  await expect(page.getByText("3840 × 1600", { exact: true })).toBeVisible();
  await page.clock.runFor(2000);
  await expect(
    page.getByText("No active player", { exact: true }).last(),
  ).toBeVisible();
  await expect(page.getByText("3840 × 1600", { exact: true })).toHaveCount(0);
  tvMode = "provider";
  stage = "CaptureRejected";
  await page.clock.runFor(2000);
  await expect(
    page.getByText("Provider web player", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("3840 × 1600", { exact: true })).toHaveCount(0);
  tvMode = "app";
  hasPlayback = false;
  await page.clock.runFor(2000);
  await expect(
    page.getByText("No active player", { exact: true }).last(),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Back to remote", exact: true })
    .click();
  const before = samples;
  await page.clock.runFor(2400);
  expect(samples).toBe(before);
  await context.close();
});

test("older host diagnostic errors preserve usable remote controls", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("cinesphere-session", "fixture"),
  );
  await page.route("**/api/events", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/state", (route) =>
    route.fulfill({
      json: {
        protocolVersion: 5,
        hostRevision: 0,
        mode: "app",
        title: "CineSphere",
        fields: [],
        playback: null,
      },
    }),
  );
  await page.route("**/api/diagnostics", (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  await page.goto("/");
  await expect(page.locator("#connection")).toHaveText("Connected to your TV");
  await page.getByRole("button", { name: "Diagnostics", exact: true }).click();
  await expect(
    page.getByText("TV diagnostics unavailable. Update the TV app."),
  ).toBeVisible();
  await expect(
    page.getByText("HTTP 404", { exact: false }).last(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Back to remote", exact: true })
    .click();
  await expect(page.locator('[data-key="Enter"]')).toBeEnabled();
});
