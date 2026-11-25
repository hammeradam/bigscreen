import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";

for (const action of ["open", "play"] as const) {
  test(`Settings wins over a delayed phone ${action}`, async ({ page }) => {
    await asDirectHost(page);
    const status = {
      protocolVersion: 8,
      hostRevision: 1,
      mode: "app",
      paired: true,
      pairing: null,
      pending: null,
    };
    let queued = false,
      polls = 0,
      resolving = false;
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: status }),
    );
    await page.route("**/tv/state", (route) =>
      route.fulfill({ json: { accepted: true } }),
    );
    await page.route("**/tv/commands", (route) => {
      polls++;
      const commands = queued
        ? [{ id: 1, type: "cast", action, titleType: "movie", titleId: 693134 }]
        : [];
      queued = false;
      return route.fulfill({
        json: { commands, paired: true, hostRevision: 1 },
      });
    });
    await page.route("**/3/movie/693134?**", async (route) => {
      resolving = true;
      await delayed;
      await route.fallback();
    });
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeVisible();
    queued = true;
    await expect.poll(() => resolving).toBe(true);
    await page.locator('[data-focus="nav-settings"]').click();
    const before = polls;
    release();
    await expect.poll(() => polls).toBeGreaterThan(before);
    await expect(
      page.locator('[data-focus="settings-provider-native"]'),
    ).toBeVisible();
    await expect(page.locator('[data-focus="details-play"]')).toHaveCount(0);
    await expect(page.locator("video")).toHaveCount(0);
  });
}
