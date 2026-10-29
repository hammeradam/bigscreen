import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { catalog } from "../fixtures/catalog";

test("Continue Watching removal supports Undo and persists without deleting sources", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    async (media) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setProgress({
        key: "movie:693134",
        media,
        seconds: 60,
        duration: 120,
        updatedAt: Date.now(),
      });
      await storage.setSource({
        key: "movie:693134",
        url: "https://media.test/resume.mp4",
      });
    },
    catalog.find((m) => m.id === 693134)!,
  );
  await page.reload();
  await page.getByRole("button", { name: "Manage Continue Watching" }).click();
  const width = await page
    .locator(".continue-item .media-card")
    .evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(300);
  await page.screenshot({ path: "artifacts/continue-watching.png" });
  await page
    .getByRole("button", {
      name: "Remove Dune: Part Two from Continue Watching",
    })
    .click();
  await expect(page.locator('[data-focus="continue-manage"]')).toBeFocused();
  await expect(
    page.locator('[data-focus="continue-movie:693134"]'),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Undo removal" }).click();
  await expect(
    page.locator('[data-focus="remove-movie:693134"]'),
  ).toBeFocused();
  await page.locator('[data-focus="remove-movie:693134"]').click();
  await expect(page.locator('[data-focus="continue-manage"]')).toBeFocused();
  await page.reload();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Manage Continue Watching" }),
  ).toHaveCount(0);
  const source = await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    return storage.source("movie:693134");
  });
  expect(source?.url).toBe("https://media.test/resume.mp4");
});
