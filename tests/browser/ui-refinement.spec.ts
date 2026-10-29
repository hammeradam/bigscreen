import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("typed search can be edited, cleared and used with the remote keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const field = page.getByRole("textbox", {
    name: "Search movies and TV shows",
  });
  await field.fill("dune");
  await expect(
    page.getByRole("button", { name: "Details for Dune: Part Two" }),
  ).toBeVisible();
  await field.press("Enter");
  await expect(
    page.locator('[data-focus="result-movie-693134"]'),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await field.fill("zzzz-no-title");
  await expect(
    page.getByRole("heading", { name: "No matching titles" }),
  ).toBeVisible();
  await page.locator('[data-focus="key-clear"]').click();
  await expect(field).toHaveValue("");
  await page.locator('[data-focus="key-symbols"]').click();
  await page.keyboard.press("Escape");
  await expect(field).toBeFocused();
  await field.press("Enter");
  await expect(page.locator('[data-focus="key-À"]')).toBeFocused();
});

test("browse filters expose the selected category", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const all = page.locator('[data-focus="genre-All"]');
  await expect(all).toHaveAttribute("aria-pressed", "true");
  const genre = page
    .getByRole("group", { name: "Genre", exact: true })
    .getByRole("button")
    .nth(1);
  await genre.click();
  await expect(genre).toHaveAttribute("aria-pressed", "true");
  await expect(all).toHaveAttribute("aria-pressed", "false");
});

for (const scale of [1, 2]) {
  test(`header focus rings have breathing room at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const tabs = page.locator(".topbar nav button");
    for (let index = 1; index < (await tabs.count()); index++) {
      const previous = await tabs.nth(index - 1).boundingBox();
      const current = await tabs.nth(index).boundingBox();
      expect(current!.x - previous!.x - previous!.width).toBeGreaterThanOrEqual(
        23 * scale,
      );
    }
    for (const id of [
      "brand-home",
      "nav-home",
      "nav-movies",
      "nav-tv",
      "nav-list",
      "nav-search",
      "nav-settings",
    ]) {
      const control = page.locator(`[data-focus="${id}"]`);
      await control.focus();
      const spacing = await control.evaluate((element) => {
        const header = element.closest("header")!.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const ring =
          parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        return {
          top: box.top - ring - header.top,
          bottom: header.bottom - box.bottom - ring,
        };
      });
      expect(spacing.top).toBeGreaterThanOrEqual(11 * scale);
      expect(spacing.bottom).toBeGreaterThanOrEqual(11 * scale);
    }
  });
}
