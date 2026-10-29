import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const scale of [1, 2]) {
  for (const view of ["home", "movies"] as const) {
    test(`Up scrolls ${view} to the top before entering the header at ${scale}×`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
      await page.goto("/");
      await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
      if (view === "movies") {
        await page.getByRole("button", { name: "Movies", exact: true }).click();
        // Let the route's 50ms initial-focus timer finish before positioning
        // focus on a lower card; clicking the tab also focuses it immediately.
        await page.waitForTimeout(100);
        await expect(page.locator('[data-focus="nav-movies"]')).toBeFocused();
      }
      const viewport = page.locator("main.scroll-page");
      const cards = viewport.locator(".media-card");
      await expect(cards.first()).toBeVisible();
      // Reproduce a user browsing the lower shelves/rows.
      await cards.last().focus();
      await expect
        .poll(() => viewport.evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);
      let reachedHeader = false;
      for (let step = 0; step < 25; step++) {
        const before = await viewport.evaluate((el) => el.scrollTop);
        await page.keyboard.press("ArrowUp");
        reachedHeader = await page
          .locator("header")
          .evaluate((el) => el.contains(document.activeElement));
        if (before > 1)
          expect(
            reachedHeader,
            "Header must not steal focus while content is scrolled",
          ).toBe(false);
        if (reachedHeader) break;
      }
      expect(reachedHeader).toBe(true);
      expect(await viewport.evaluate((el) => el.scrollTop)).toBe(0);
    });
  }
}

test("Up at the first control reveals the page top before focusing the header", async ({
  page,
}) => {
  await page.goto("/");
  const first = page.locator('[data-focus="hero-details"]');
  await expect(first).toBeFocused();
  const viewport = page.locator(".home-page");
  await viewport.evaluate((el) => {
    el.scrollTop = 80;
  });
  await page.keyboard.press("ArrowUp");
  await expect(first).toBeFocused();
  expect(await viewport.evaluate((el) => el.scrollTop)).toBe(0);
  await page.keyboard.press("ArrowUp");
  expect(
    await page
      .locator("header")
      .evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true);
});
