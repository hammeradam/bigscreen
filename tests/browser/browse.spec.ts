import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

async function connect(page: Page) {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("TMDB Read Access Token").fill("test-token");
  await page.getByRole("button", { name: "Save connection" }).click();
  await expect(page.getByText("TMDB configured")).toBeVisible();
  await page.getByRole("button", { name: "Movies", exact: true }).click();
}
const movie = (id: number, title: string) => ({
  id,
  title,
  release_date: "2024-01-01",
  genre_ids: [18],
});

test("connected collection supports genre filtering and sorting", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  await page
    .getByRole("button", { name: "Science Fiction", exact: true })
    .click();
  await page.getByRole("button", { name: "Oldest", exact: true }).click();
  await expect(page.locator(".catalog-grid .card-title").first()).toHaveText(
    "Inception",
  );
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(7);
  await page.getByRole("button", { name: "Newest", exact: true }).click();
  await expect(page.locator(".catalog-grid .card-title").first()).toHaveText(
    "Dune: Part Two",
  );
  await expect(
    page.getByRole("button", { name: "Science Fiction", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("full-catalog genres and retry retain query and page, then focus appended results", async ({
  page,
}) => {
  const requested: string[] = [];
  let failed = false;
  await page.route("https://api.themoviedb.org/3/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/authentication"))
      return route.fulfill({ json: { success: true } });
    if (url.pathname.includes("/genre/"))
      return route.fulfill({
        json: {
          genres: [
            { id: 18, name: "Drama" },
            { id: 99, name: "Documentary" },
          ],
        },
      });
    if (!url.pathname.includes("/discover/"))
      return route.fulfill({ json: { results: [movie(1, "Initial movie")] } });
    requested.push(url.search);
    const genre = url.searchParams.get("with_genres");
    const number = Number(url.searchParams.get("page"));
    if (number === 2 && !failed) {
      failed = true;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({
      json: {
        results: [
          movie(
            number + (genre ? 10 : 0),
            genre ? `Documentary ${number}` : "Initial movie",
          ),
        ],
        total_pages: 2,
      },
    });
  });
  await connect(page);
  await page.getByRole("button", { name: "Documentary", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Details for Documentary 1" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Highest rated", exact: true })
    .click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(1);
  await page.locator('[data-focus="browse-more"]').click();
  await expect(page.locator('[data-focus="browse-retry"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Details for Documentary 2" }),
  ).toBeFocused();
  expect(
    requested.filter((q) => new URLSearchParams(q).get("page") === "2"),
  ).toHaveLength(2);
  for (const query of requested.slice(-2)) {
    const params = new URLSearchParams(query);
    expect(params.get("with_genres")).toBe("99");
    expect(params.get("sort_by")).toBe("vote_average.desc");
  }
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(2);
});

test("genre-list errors do not block browsing or sorting", async ({ page }) => {
  await page.route("https://api.themoviedb.org/3/**", (route) => {
    if (route.request().url().endsWith("/authentication"))
      return route.fulfill({ json: { success: true } });
    if (route.request().url().includes("/genre/"))
      return route.fulfill({ status: 503, json: {} });
    return route.fulfill({
      json: { results: [movie(1, "Available movie")], total_pages: 1 },
    });
  });
  await connect(page);
  await expect(
    page.getByRole("button", { name: "Details for Available movie" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Retry genres" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Newest", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Details for Available movie" }),
  ).toBeVisible();
});

test("late responses from a previous sort cannot replace the current results", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  let received = false;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("https://api.themoviedb.org/3/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/authentication"))
      return route.fulfill({ json: { success: true } });
    if (url.pathname.includes("/genre/"))
      return route.fulfill({ json: { genres: [{ id: 18, name: "Drama" }] } });
    if (
      url.pathname.includes("/discover/") &&
      url.searchParams.has("with_genres")
    ) {
      if (url.searchParams.get("sort_by") === "popularity.desc") {
        received = true;
        await delayed;
        return route.fulfill({
          json: { results: [movie(2, "Obsolete result")], total_pages: 1 },
        });
      }
      return route.fulfill({
        json: { results: [movie(3, "Newest result")], total_pages: 1 },
      });
    }
    return route.fulfill({
      json: { results: [movie(1, "Initial movie")], total_pages: 1 },
    });
  });
  await connect(page);
  await page.getByRole("button", { name: "Drama", exact: true }).click();
  await expect.poll(() => received).toBe(true);
  await page.getByRole("button", { name: "Newest", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Details for Newest result" }),
  ).toBeVisible();
  const response = page.waitForResponse(
    (res) =>
      res.url().includes("/discover/") &&
      res.url().includes("popularity.desc") &&
      res.url().includes("with_genres"),
  );
  release!();
  await (await response).finished();
  await expect(page.locator(".catalog-grid .card-title")).toHaveText([
    "Newest result",
  ]);
});

for (const scale of [1, 2]) {
  test(`every genre remains reachable using the remote at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.route("https://api.themoviedb.org/3/**", (route) => {
      if (route.request().url().endsWith("/authentication"))
        return route.fulfill({ json: { success: true } });
      if (route.request().url().includes("/genre/"))
        return route.fulfill({
          json: {
            genres: Array.from({ length: 20 }, (_, i) => ({
              id: i + 1,
              name: `Category ${i + 1}`,
            })),
          },
        });
      return route.fulfill({
        json: { results: [movie(1, "Initial movie")], total_pages: 1 },
      });
    });
    await connect(page);
    await expect(
      page.getByRole("button", { name: "Category 20", exact: true }),
    ).toBeAttached();
    await page.locator('[data-focus="genre-All"]').focus();
    for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("button", { name: "Category 20", exact: true }),
    ).toBeFocused();
    const strip = page.getByRole("group", { name: "Genre", exact: true });
    expect(await strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    const bounds = await strip.boundingBox();
    const last = await page
      .getByRole("button", { name: "Category 20", exact: true })
      .boundingBox();
    expect(last!.x + last!.width).toBeLessThanOrEqual(
      bounds!.x + bounds!.width,
    );
  });
}

test("initial page focus does not override a quick user selection", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.clock.install();
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const genre = page.locator('[data-focus="genre-All"]');
  await genre.focus();
  await page.clock.runFor(100);
  await expect(genre).toBeFocused();
});
