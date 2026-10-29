import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  const bytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/clean.mp4", (route) =>
    route.fulfill({
      contentType: "video/mp4",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: bytes,
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-native"]').click();
  await expect(
    page.locator('[data-focus="settings-provider-native"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("https://media.test/clean.mp4");
  await page.locator('[data-focus="source-play"]').click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => !v.paused),
    )
    .toBe(true);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.loop = true;
  });
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.clock.install();
});

test("idle controls hide; first OK reveals without pausing, then OK pauses", async ({
  page,
}) => {
  await page.clock.fastForward(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await expect(page.locator('[data-focus="player-surface"]')).toBeFocused();
  await page.screenshot({ path: "artifacts/cleaner-viewing.png" });
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
  ).toBe(false);
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
    )
    .toBe(true);
  await page.clock.fastForward(10000);
  await expect(page.locator(".player-top")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
});

test("arrows wake without navigation, media pause reveals controls, buffering and errors stay visible", async ({
  page,
}) => {
  await page.clock.fastForward(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
  await page.clock.fastForward(3100);
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 19 })),
  );
  await expect(page.locator(".player-top")).toBeVisible();
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 415 })),
  );
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => !v.paused),
    )
    .toBe(true);
  await page.locator("video").dispatchEvent("waiting");
  await page.clock.fastForward(10000);
  await expect(page.locator(".player-top")).toBeVisible();
  await page.locator("video").dispatchEvent("error");
  await expect(
    page.getByRole("dialog", { name: "Playback interrupted" }),
  ).toBeVisible();
  await expect(page.locator('[data-focus="player-retry"]')).toBeFocused();
  await page.clock.fastForward(10000);
  await expect(page.locator('[data-focus="player-retry"]')).toBeFocused();
});
