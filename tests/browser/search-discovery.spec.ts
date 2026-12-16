import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const height of [1080, 2160]) {
  for (const large of [false, true]) {
    test(`Search discovery, remote and Details return at ${height}p ${large ? "large" : "normal"} text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: (height * 16) / 9, height });
      await page.addInitScript(() => {
        localStorage.setItem(
          "cinesphere-recent-searches",
          JSON.stringify(["dune", "alien"]),
        );
      });
      await page.goto("/");
      if (large) {
        await page
          .getByRole("button", { name: "Settings", exact: true })
          .click();
        await page.locator('[data-focus="settings-largeText"]').click();
      }
      await page.getByRole("button", { name: "Search", exact: true }).click();
      const input = page.getByLabel("Search movies and TV shows");
      const trending = page.locator(".search-trending .media-card");
      await expect(trending).toHaveCount(6);
      await expect(
        page.getByRole("heading", { name: "Recent searches" }),
      ).toBeVisible();
      await input.focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.locator('[data-focus="key-A"]')).toBeFocused();
      const edge = page.locator('[data-focus="key-L"]');
      await edge.focus();
      await page.keyboard.press("ArrowRight");
      await expect(
        page.getByRole("button", { name: "dune", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(trending.first()).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(edge).toBeFocused();
      await page.screenshot({
        path: `artifacts/search-discovery/${height}-${large ? "large" : "normal"}-discovery.png`,
        animations: "disabled",
      });
      await trending.last().focus();
      const id = await trending.last().getAttribute("data-focus");
      const offsets = await page.locator(".search-trending").evaluate((el) => ({
        left: el.scrollLeft,
        top: el.parentElement!.scrollTop,
      }));
      expect(offsets.left).toBeGreaterThan(0);
      await page.keyboard.press("Enter");
      await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(`[data-focus="${id}"]`)).toBeFocused();
      await expect(input).toHaveValue("");
      await expect(page.locator(".keyboard")).toBeVisible();
      const restored = await page
        .locator(".search-trending")
        .evaluate((el) => ({
          left: el.scrollLeft,
          top: el.parentElement!.scrollTop,
        }));
      expect(restored.left).toBeCloseTo(offsets.left, 0);
      expect(restored.top).toBeCloseTo(offsets.top, 0);
      await input.fill("a");
      const cards = page.locator(".results-grid .media-card");
      await expect(cards.first()).toHaveAttribute("data-focus", /^result-/);
      await edge.focus();
      await page.keyboard.press("ArrowRight");
      await expect(cards.first()).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(edge).toBeFocused();
      const columns = () =>
        page
          .locator(".results-grid")
          .evaluate(
            (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
          );
      expect(await columns()).toBe(4);
      const art = await cards.first().locator(".card-art").boundingBox();
      const caption = await cards
        .first()
        .locator(".card-caption")
        .boundingBox();
      expect(caption!.y).toBeGreaterThanOrEqual(art!.y + art!.height);
      await page.screenshot({
        path: `artifacts/search-discovery/${height}-${large ? "large" : "normal"}-results-open.png`,
        animations: "disabled",
      });
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(cards.first()).toBeFocused();
      expect(await columns()).toBe(6);
      await expect(page.locator(".keyboard")).toHaveCount(0);
      await page.screenshot({
        path: `artifacts/search-discovery/${height}-${large ? "large" : "normal"}-results-expanded.png`,
        animations: "disabled",
      });
    });
  }
}

test("blank discovery has no invented recents and Done enters trending", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Recent searches" }),
  ).toHaveCount(0);
  const first = page.locator(".search-trending .media-card").first();
  await expect(first).toBeVisible();
  await page.locator('[data-focus="key-F"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator('[data-focus="key-F"]')).toBeFocused();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByLabel("Search movies and TV shows")).toBeFocused();
});

test("failed trending leaves keyboard and search usable", async ({ page }) => {
  await page.route("**/trending/movie/week?**", (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.getByText(
      "Trending titles are unavailable. You can still search movies and TV shows.",
    ),
  ).toBeVisible();
  await page.locator('[data-focus="key-F"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus="key-F"]')).toBeFocused();
  await page.getByLabel("Search movies and TV shows").fill("dune");
  await expect(page.locator(".results-grid .media-card").first()).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".results-grid .media-card").first()).toBeFocused();
});

test("Done during loading preserves focus and search failure keeps a remote retry path", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let fail = false;
  await page.route("**/search/**", async (route) => {
    await gate;
    return fail ? route.fulfill({ status: 503, json: {} }) : route.fallback();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const input = page.getByLabel("Search movies and TV shows");
  await input.fill("dune");
  await expect(page.getByRole("status")).toContainText("Searching the catalog");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(input).toBeFocused();
  release();
  await expect(page.locator(".results-grid .media-card").first()).toBeVisible();
  await expect(input).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".results-grid .media-card").first()).toBeFocused();
  await input.focus();
  await page.keyboard.press("Enter");
  fail = true;
  await input.fill("batman");
  const retry = page.locator('[data-focus="search-retry"]');
  await expect(retry).toBeVisible();
  await page.locator('[data-focus="key-R"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(retry).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator('[data-focus="key-R"]')).toBeFocused();
  fail = false;
  await retry.click();
  await expect(page.locator(".results-grid .media-card").first()).toBeVisible();
});

test("blank loading keeps remote focus safe and Down enters discovery when ready", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/trending/movie/week?**", async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Loading trending titles",
  );
  await page.locator('[data-focus="key-F"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus="key-F"]')).toBeFocused();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByLabel("Search movies and TV shows")).toBeFocused();
  release();
  await expect(
    page.locator(".search-trending .media-card").first(),
  ).toBeVisible();
  await expect(page.getByLabel("Search movies and TV shows")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.locator(".search-trending .media-card").first(),
  ).toBeFocused();
});
