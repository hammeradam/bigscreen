import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const [fill, background] of [
  ["#fa781e", "rgb(28, 24, 22)"],
  ["#1e6ef0", "rgb(10, 23, 39)"],
]) {
  test(`artwork tint carries from Home to Details for ${fill}`, async ({
    page,
  }) => {
    await page.route("**/w300/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path fill="${fill}" d="M0 0h16v16H0z"/></svg>`,
      }),
    );
    await page.goto("/");
    await expect(page.locator(".home-page")).toHaveCSS(
      "background-color",
      background,
    );
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await page.locator('[data-focus="hero-details"]').click();
    await expect(page.locator(".details-page")).toHaveCSS(
      "background-color",
      background,
    );
    await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
  });
}

test("unavailable artwork sampling leaves the neutral theme usable", async ({
  page,
}) => {
  await page.route("**/w300/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".home-page")).toHaveCSS(
    "background-color",
    "rgb(8, 14, 20)",
  );
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator(".details-page")).toHaveCSS(
    "background-color",
    "rgb(8, 14, 20)",
  );
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
});
