import { expect } from "@playwright/test";
import { test } from "../browser/fixtures";

test("production IIFE supports remote navigation and saved titles under the TV CSP", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/", async (route) => {
    if (!route.request().isNavigationRequest()) return route.fallback();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src https:; media-src https: blob:;",
      },
    });
  });
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(page.locator(".hero h1")).toHaveCSS("font-size", "80px");
  await page.keyboard.press("Enter");
  const save = page.locator('[data-focus="details-save"]');
  await expect(save).toBeVisible();
  await save.click();
  await expect(save).toHaveText("In My List");
  await page.getByRole("button", { name: "My List", exact: true }).click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(1);
  await page.reload();
  await page.getByRole("button", { name: "My List", exact: true }).click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(1);
  expect(errors).toEqual([]);
});
