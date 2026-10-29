import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-native"]').click();
  await expect(
    page.locator('[data-focus="settings-provider-native"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Home", exact: true }).click();
});

test("Back while saving a source does not launch playback after the write finishes", async ({
  page,
}) => {
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("https://media.test/delayed.mp4");
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (
      ...args: Parameters<typeof original>
    ) {
      const tx = original.apply(this, args);
      if (args[0] === "sources" && args[1] === "readwrite") {
        Object.defineProperty(tx, "oncomplete", {
          set(handler) {
            tx.addEventListener("complete", (event) => {
              (window as any).finishSourceSave = () => {
                handler.call(tx, event);
                (window as any).sourceSaved = true;
              };
            });
          },
        });
      }
      return tx;
    };
  });
  await page.locator('[data-focus="source-play"]').click();
  await expect(page.locator('[data-focus="source-play"]')).toBeDisabled();
  await expect
    .poll(() => page.evaluate(() => typeof (window as any).finishSourceSave))
    .toBe("function");
  await page.keyboard.press("Escape");
  await page.evaluate(() => (window as any).finishSourceSave());
  await expect
    .poll(() => page.evaluate(() => (window as any).sourceSaved))
    .toBe(true);
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
});

test("hiding an ended episode cancels automatic next playback", async ({
  page,
}) => {
  const videoBytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/*.mp4", (route) =>
    route.fulfill({
      contentType: "video/mp4",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: videoBytes,
    }),
  );
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSource({
      key: "tv:100088:1:1",
      url: "https://media.test/first.mp4",
    });
    await storage.setSource({
      key: "tv:100088:1:2",
      url: "https://media.test/next.mp4",
    });
  });
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  await page.locator('[data-focus="episode-1"]').click();
  await expect(page.locator("video")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video: HTMLVideoElement) => video.readyState),
    )
    .toBeGreaterThan(1);
  await page
    .locator("video")
    .evaluate((video: HTMLVideoElement) => video.pause());
  await page.clock.install();
  await expect
    .poll(async () => {
      await page.locator("video").dispatchEvent("ended");
      return page.locator('[data-focus="player-next"]').count();
    })
    .toBe(1);
  await expect(page.getByText(/Starts in \d+ seconds/)).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.fastForward(20000);
  await expect(page.getByText(/Starts in \d+ seconds/)).toHaveCount(0);
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/first.mp4",
  );
});
