import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("Back restores typed search, results, keyboard state, focus and scroll without another search", async ({
  page,
}) => {
  let calls = 0;
  await page.route("https://api.themoviedb.org/3/search/multi**", (route) => {
    calls++;
    return route.fallback();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search movies and TV shows").fill("a");
  const cards = page.locator(".search-results .media-card");
  await expect(cards.first()).toBeVisible();
  await page.locator('[data-focus="key-done"]').click();
  await expect(cards.first()).toBeFocused();
  await cards.last().focus();
  const id = await cards.last().getAttribute("data-focus");
  const count = await cards.count();
  const top = await page
    .locator(".search-results")
    .evaluate((el) => el.scrollTop);
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Search movies and TV shows")).toHaveValue("a");
  await expect(page.locator(`[data-focus="${id}"]`)).toBeFocused();
  await expect(
    page.getByRole("region", { name: "On-screen keyboard" }),
  ).toHaveCount(0);
  await expect(cards).toHaveCount(count);
  expect(
    await page.locator(".search-results").evaluate((el) => el.scrollTop),
  ).toBeCloseTo(top, 0);
  expect(calls).toBe(1);
});

test("Back restores filtered, sorted, paginated browse results and focus", async ({
  page,
}) => {
  let calls = 0;
  await page.route("https://api.themoviedb.org/3/discover/movie**", (route) => {
    calls++;
    const number = Number(
      new URL(route.request().url()).searchParams.get("page"),
    );
    return route.fulfill({
      json: {
        results: Array.from({ length: 18 }, (_, i) => ({
          id: number * 100 + i,
          title: `Movie ${number}-${i}`,
          release_date: "2024-01-01",
          genre_ids: [878],
        })),
        total_pages: 3,
      },
    });
  });
  await page.route(/https:\/\/api.themoviedb.org\/3\/movie\/\d+\?/, (route) =>
    route.fulfill({
      json: { id: 205, title: "Selected movie", release_date: "2024-01-01" },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  await page
    .getByRole("button", { name: "Science Fiction", exact: true })
    .click();
  await page.getByRole("button", { name: "Newest", exact: true }).click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(18);
  await page.locator('[data-focus="browse-more"]').click();
  const cards = page.locator(".catalog-grid .media-card");
  await expect(cards).toHaveCount(36);
  // Stay above the automatic-load threshold while testing restoration itself.
  await cards.nth(23).focus();
  const top = await page
    .locator("main.scroll-page")
    .evaluate((el) => el.scrollTop);
  const before = calls;
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Science Fiction", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Newest", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(36);
  await expect(page.locator('[data-focus="browse-movie:205"]')).toBeFocused();
  expect(
    await page.locator("main.scroll-page").evaluate((el) => el.scrollTop),
  ).toBeCloseTo(top, 0);
  expect(calls).toBe(before);
  await page.locator('[data-focus="browse-more"]').click();
  await expect(cards).toHaveCount(54);
});

test("Back restores horizontal Home shelf position", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  const shelf = page.locator(".shelf-track").first();
  await shelf.locator(".media-card").last().focus();
  // Preserve the user's exact offset, not just scrollIntoView's alignment.
  await shelf.evaluate((el) => {
    el.scrollLeft -= 40;
  });
  const left = await shelf.evaluate((el) => el.scrollLeft);
  const top = await page.locator(".home-page").evaluate((el) => el.scrollTop);
  const id = await shelf
    .locator(".media-card")
    .last()
    .getAttribute("data-focus");
  expect(left).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(`[data-focus="${id}"]`)).toBeFocused();
  expect(await shelf.evaluate((el) => el.scrollLeft)).toBeCloseTo(left, 0);
  expect(
    await page.locator(".home-page").evaluate((el) => el.scrollTop),
  ).toBeCloseTo(top, 0);
});

test("Back preserves an open accented keyboard and reflects saved-title changes", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search movies and TV shows").fill("dune");
  const card = page.locator('[data-focus="result-movie-693134"]');
  await expect(card).toBeVisible();
  await page.locator('[data-focus="key-symbols"]').click();
  await card.click();
  await page.locator('[data-focus="details-save"]').click();
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  await expect(page.locator('[data-focus="key-À"]')).toBeVisible();
  await expect(card.locator(".saved-badge")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("region", { name: "On-screen keyboard" }),
  ).toHaveCount(0);
});

test("leaving a view through navigation starts a fresh search and browse context", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  await page
    .getByRole("button", { name: "Science Fiction", exact: true })
    .click();
  await page.getByRole("button", { name: "Newest", exact: true }).click();
  await page.locator(".catalog-grid .media-card").first().click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-language"]').click();
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  await expect(page.locator('[data-focus="genre-All"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator('[data-focus="sort-popular"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search movies and TV shows").fill("dune");
  await page.locator(".search-results .media-card").first().click();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByLabel("Search movies and TV shows")).toHaveValue("");
});

test("reselecting the active tab clears its search or browse state", async ({
  page,
}) => {
  await page.goto("/");
  const movies = page.getByRole("button", { name: "Movies", exact: true });
  await movies.click();
  await page.getByRole("button", { name: "Newest", exact: true }).click();
  await movies.click();
  await expect(page.locator('[data-focus="sort-popular"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const search = page.getByRole("button", { name: "Search", exact: true });
  await search.click();
  await page.getByLabel("Search movies and TV shows").fill("dune");
  await expect(
    page.locator(".search-results .media-card").first(),
  ).toBeVisible();
  await search.click();
  await expect(page.getByLabel("Search movies and TV shows")).toHaveValue("");
});

test("scroll restoration matches shelf identity when another shelf is inserted", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  const shelf = page.locator('[data-scroll-id="shelf-Trending this week"]');
  await shelf.locator(".media-card").last().focus();
  const restored = await page.evaluate(async () => {
    // Exercise the restoration helper against a changing shelf layout.
    const modulePath = "/src/lib/viewMemory.ts";
    const { captureScroll, restoreScroll } = await import(modulePath);
    const target = document.querySelector<HTMLElement>(
      '[data-scroll-id="shelf-Trending this week"]',
    )!;
    const expected = target.scrollLeft;
    const saved = captureScroll();
    const inserted = target.cloneNode(true) as HTMLElement;
    inserted.dataset.scrollId = "shelf-Pick up where you left off";
    target.parentElement!.before(inserted);
    target.scrollLeft = 0;
    restoreScroll(saved);
    const result = {
      expected,
      actual: target.scrollLeft,
      inserted: inserted.scrollLeft,
    };
    inserted.remove();
    return result;
  });
  expect(restored.expected).toBeGreaterThan(0);
  expect(restored.actual).toBeCloseTo(restored.expected, 0);
  expect(restored.inserted).toBe(0);
});
