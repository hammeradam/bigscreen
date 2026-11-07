import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  const bytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/clean.mp4", (route) => {
    const range = route
      .request()
      .headers()
      .range?.match(/bytes=(\d+)-(\d*)/);
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2]
      ? Math.min(Number(range[2]), bytes.length - 1)
      : bytes.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      contentType: "video/mp4",
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Accept-Ranges": "bytes",
        ...(range
          ? { "Content-Range": `bytes ${start}-${end}/${bytes.length}` }
          : {}),
      },
      body: bytes.subarray(start, end + 1),
    });
  });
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
});

test("idle controls hide; first OK reveals without pausing, then OK pauses", async ({
  page,
}) => {
  await page.clock.install();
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
  await page.clock.install();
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

test("the timeline is focusable and the remote seeks without leaving it", async ({
  page,
}) => {
  await page.locator("video").evaluate((v: HTMLVideoElement) => v.pause());
  const before = await page
    .locator("video")
    .evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.locator('[data-focus="player-toggle"]').focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-focus="player-timeline"]')).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeGreaterThan(before + 1);
  await expect(page.locator('[data-focus="player-timeline"]')).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeLessThan(1);
  await expect(page.locator('[data-focus="player-timeline"]')).toBeFocused();
});

test("seek controls stay readable over dark video and mute exposes its state", async ({
  page,
}) => {
  await page.clock.install();
  for (const id of ["player-rewind", "player-forward"]) {
    const control = page.locator(`[data-focus="${id}"]`);
    await control.focus();
    const contrast = await control.evaluate((element) => {
      const style = getComputedStyle(element);
      const rgb = (color: string) => color.match(/[\d.]+/g)!.map(Number);
      const background = rgb(style.backgroundColor);
      const alpha = background[3] ?? 1;
      const light = (channels: number[]) =>
        channels.slice(0, 3).reduce((sum, channel, index) => {
          const value = channel / 255;
          return (
            sum +
            (value <= 0.04045
              ? value / 12.92
              : ((value + 0.055) / 1.055) ** 2.4) *
              [0.2126, 0.7152, 0.0722][index]
          );
        }, 0);
      // A dark film frame or letterbox must not erase the focused label.
      const bg = light(background.map((value) => value * alpha));
      const fg = light(rgb(style.color));
      return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
  const mute = page.locator('[data-focus="player-mute"]');
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({
    path: "artifacts/tv-design-pass3/native-controls.png",
  });
});
