import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("leaving Settings cancels pending replacement credentials", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route(
    "https://api.themoviedb.org/3/authentication",
    async (route) => {
      requested = true;
      await pending;
      await route.fulfill({ json: { success: true } }).catch(() => {});
    },
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("TMDB Read Access Token").fill("replacement-token");
  await page.getByRole("button", { name: "Save connection" }).click();
  await expect.poll(() => requested).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  release();
  // Allow the late request and its state callbacks to finish before reloading.
  await page.waitForTimeout(150);
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByLabel("TMDB Read Access Token")).toHaveValue(
    "fixture-token",
  );
});

test("background Home completion does not steal browse focus", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "https://api.themoviedb.org/3/tv/popular**",
    async (route) => {
      await pending;
      await route.fulfill({ json: { results: [] } });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const choice = page.getByRole("button", {
    name: "Science Fiction",
    exact: true,
  });
  await choice.click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(7);
  await page.clock.install();
  const response = page.waitForResponse((res) =>
    res.url().includes("/tv/popular"),
  );
  release();
  await (await response).finished();
  await page.clock.runFor(150);
  await expect(choice).toBeFocused();
});
