import { expect } from "@playwright/test";
import { test } from "./fixtures";
test.beforeEach(async ({ page }) => {
  await page.route("https://vidsrc.buzz/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><title>Provider fixture</title><body style="background:#111;color:white"><h1>External provider fixture</h1><button>Provider control</button></body>',
    }),
  );
});
test("VidSrc Play embeds a movie ID without asking for a source URL", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await expect(
    page.locator('[data-focus="settings-provider-vidsrc"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await page.locator('[data-focus="details-play"]').click();
  const frame = page.locator(".embed-content iframe");
  await expect(frame).toHaveAttribute(
    "src",
    "https://vidsrc.buzz/embed/movie/693134?autoplay=true",
  );
  await expect(
    page.getByRole("dialog", { name: "Playback source" }),
  ).not.toBeVisible();
  await expect(
    page
      .frameLocator(".embed-content iframe")
      .getByRole("heading", { name: "External provider fixture" }),
  ).toBeVisible();
  await expect(page.locator('[data-focus="embed-enter"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="embed-controls"]')).toBeFocused();
  // Provider events are undocumented. Never invent progress from untrusted messages.
  await page.evaluate(() =>
    window.postMessage(
      { type: "timeupdate", currentTime: 900, duration: 1000 },
      "*",
    ),
  );
  const progress = await page.evaluate(
    () =>
      new Promise<unknown[]>((resolve) => {
        const r = indexedDB.open("cinesphere", 1);
        r.onsuccess = () => {
          const q = r.result
            .transaction("progress")
            .objectStore("progress")
            .getAll();
          q.onsuccess = () => resolve(q.result);
        };
      }),
  );
  expect(progress).toEqual([]);
  await page.keyboard.press("Escape");
  await page.locator('[data-focus="embed-native"]').click();
  await expect(
    page.getByRole("dialog", { name: "Playback source" }),
  ).toBeVisible();
});
test("episodes use the correct series, season and episode path; Return restores details", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await expect(
    page.locator('[data-focus="settings-provider-vidsrc"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us" })
    .click();
  await page.getByRole("button", { name: /Infected/ }).click();
  await expect(page.locator(".embed-content iframe")).toHaveAttribute(
    "src",
    "https://vidsrc.buzz/embed/tv/100088/1/2?autoplay=true",
  );
  await expect(page.locator('[data-focus="embed-enter"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "The Last of Us", exact: true }),
  ).toBeVisible();
});
