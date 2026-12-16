import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./fixtures";

async function delay(page: Page, pattern: string) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(pattern, async (route) => {
    await gate;
    await route.fallback();
  });
  return release;
}

async function expectStatic(placeholder: Locator, ratio: number) {
  await expect(placeholder).toBeVisible();
  await expect(
    placeholder.locator("button, a, input, [tabindex], [data-focus]"),
  ).toHaveCount(0);
  await expect(placeholder.locator('[aria-hidden="true"]')).toHaveCount(1);
  const art = placeholder.locator(".skeleton-art").first();
  const box = (await art.boundingBox())!;
  expect(box.height / box.width).toBeCloseTo(ratio, 2);
  expect(
    await art.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
}

for (const scale of [1, 2]) {
  test(`Home reserves its spotlight without focusable placeholders at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    const release = await delay(page, "**/trending/movie/week?**");
    await page.goto("/");
    const placeholder = page
      .getByRole("status")
      .filter({ hasText: "Finding your next great watch…" });
    await expectStatic(placeholder, 1.5);
    expect(
      (await placeholder.locator(".catalog-skeleton-hero").boundingBox())!
        .height,
    ).toBeCloseTo(810 * scale, 0);
    await page.screenshot({
      path: `artifacts/catalog-skeleton/home-${scale}x.png`,
    });
    release();
    await expect(placeholder).toHaveCount(0);
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  });

  test(`episode skeletons keep the season reachable at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    const release = await delay(page, "**/tv/100088/season/1?**");
    await page.goto("/");
    await page.locator('[data-focus="home-tv:100088"]').click();
    const placeholder = page
      .getByRole("status")
      .filter({ hasText: "Loading episodes…" });
    await expectStatic(placeholder, 9 / 16);
    await expect(placeholder.locator(".skeleton-art")).toHaveCount(4);
    await page.locator('[data-focus="details-episodes"]').click();
    await expect(page.locator('[data-focus="season-1"]')).toBeFocused();
    await page.screenshot({
      path: `artifacts/catalog-skeleton/episodes-${scale}x.png`,
    });
    const skeletonBox = (await placeholder
      .locator(".skeleton-art")
      .first()
      .boundingBox())!;
    release();
    await expect(placeholder).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('[data-focus="episode-1"]')).toBeFocused();
    expect(
      (await page.locator(".episode-card .card-art").first().boundingBox())!
        .width,
    ).toBeCloseTo(skeletonBox.width, 0);
  });

  test(`Browse reserves posters while filters stay usable at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    const release = await delay(page, "**/discover/movie?**");
    await page.goto("/");
    await page.getByRole("button", { name: "Movies", exact: true }).click();
    const placeholder = page
      .getByRole("status")
      .filter({ hasText: "Loading titles…" });
    await expectStatic(placeholder, 1.5);
    await page.locator('[data-focus="genre-All"]').focus();
    await page.screenshot({
      path: `artifacts/catalog-skeleton/browse-${scale}x.png`,
    });
    release();
    await expect(placeholder).toHaveCount(0);
    await expect(
      page.locator(".catalog-grid .media-card").first(),
    ).toBeVisible();
    await expect(page.locator('[data-focus="genre-All"]')).toBeFocused();
  });

  test(`Search skeletons match open and closed keyboard columns at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    const release = await delay(page, "**/search/**");
    await page.goto("/");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const input = page.getByRole("textbox", {
      name: "Search movies and TV shows",
    });
    await input.fill("Dune");
    const placeholder = page
      .getByRole("status")
      .filter({ hasText: "Searching the catalog…" });
    await expectStatic(placeholder, 1.5);
    const columns = () =>
      placeholder
        .locator(".catalog-skeleton-grid")
        .evaluate(
          (element) =>
            getComputedStyle(element).gridTemplateColumns.split(" ").length,
        );
    expect(await columns()).toBe(4);
    await page.screenshot({
      path: `artifacts/catalog-skeleton/search-open-${scale}x.png`,
    });
    await page.locator('[data-focus="key-done"]').click();
    expect(await columns()).toBe(6);
    await page.screenshot({
      path: `artifacts/catalog-skeleton/search-closed-${scale}x.png`,
    });
    await expect(input).toBeFocused();
    release();
    await expect(placeholder).toHaveCount(0);
    await expect(
      page.locator(".results-grid .media-card").first(),
    ).toBeVisible();
    await expect(input).toBeFocused();
  });
}

for (const scenario of ["Home", "Browse", "Search", "Episodes"] as const) {
  test(`${scenario} replaces skeletons with retry controls on failure`, async ({
    page,
  }) => {
    const patterns = {
      Home: "**/trending/**",
      Browse: "**/discover/movie?**",
      Search: "**/search/**",
      Episodes: "**/tv/100088/season/1?**",
    };
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(patterns[scenario], async (route) => {
      await gate;
      await route.fulfill({ status: 503, json: {} });
    });
    await page.goto("/");
    if (scenario === "Browse")
      await page.getByRole("button", { name: "Movies", exact: true }).click();
    if (scenario === "Search") {
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page
        .getByRole("textbox", { name: "Search movies and TV shows" })
        .fill("Dune");
    }
    if (scenario === "Episodes")
      await page.locator('[data-focus="home-tv:100088"]').click();
    await expect(page.locator(".catalog-skeleton")).toBeVisible();
    release();
    await expect(page.locator(".catalog-skeleton")).toHaveCount(0);
    const retry = page.getByRole("button", {
      name: scenario === "Episodes" ? "Retry episodes" : "Try again",
      exact: true,
    });
    await expect(retry).toBeVisible();
    await page.unroute(patterns[scenario]);
    await retry.click();
    await expect(retry).toHaveCount(0);
    await expect(page.locator(".catalog-skeleton")).toHaveCount(0);
  });
}
