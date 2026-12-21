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

for (const type of ["movie", "tv"] as const) {
  for (const scale of [1, 2]) {
    test(`${type} loads more at the penultimate row without moving focus at ${scale}×`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
      const requested: number[] = [];
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        `https://api.themoviedb.org/3/discover/${type}**`,
        async (route) => {
          const number = Number(
            new URL(route.request().url()).searchParams.get("page"),
          );
          requested.push(number);
          if (number === 2) await pending;
          await route.fulfill({
            json: {
              results: Array.from({ length: 20 }, (_, i) =>
                movie(number * 100 + i, `Title ${number}-${i}`),
              ),
              total_pages: 2,
            },
          });
        },
      );
      await page.goto("/");
      await page
        .getByRole("button", {
          name: type === "movie" ? "Movies" : "TV Shows",
          exact: true,
        })
        .click();
      const cards = page.locator(".catalog-grid .media-card");
      await expect(cards).toHaveCount(20);
      // Six columns and a partial final row: indices 12–17 form the penultimate row.
      await cards.nth(6).focus();
      expect(requested).toEqual([1]);
      await cards.nth(12).focus();
      await expect.poll(() => requested).toEqual([1, 2]);
      await cards.nth(13).focus();
      await cards.nth(14).focus();
      expect(requested).toEqual([1, 2]);
      release();
      await expect(cards).toHaveCount(40);
      await expect(cards.nth(14)).toBeFocused();
      await cards.last().focus();
      await expect(page.locator('[data-focus="browse-more"]')).toHaveCount(0);
      expect(requested).toEqual([1, 2]);
    });
  }
}

test("automatic loading continues from the first appended title when More titles has focus", async ({
  page,
}) => {
  const requested: number[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "https://api.themoviedb.org/3/discover/movie**",
    async (route) => {
      const number = Number(
        new URL(route.request().url()).searchParams.get("page"),
      );
      requested.push(number);
      if (number === 2) await pending;
      await route.fulfill({
        json: {
          results: Array.from({ length: 20 }, (_, i) =>
            movie(number * 100 + i, `Title ${number}-${i}`),
          ),
          total_pages: 3,
        },
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const cards = page.locator(".catalog-grid .media-card");
  await expect(cards).toHaveCount(20);
  await cards.nth(12).focus();
  await expect.poll(() => requested).toEqual([1, 2]);
  // Keep pressing Down while page 2 is in flight so focus reaches More titles.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const more = page.locator('[data-focus="browse-more"]');
  await expect(more).toBeFocused();
  release();
  await expect(cards).toHaveCount(40);
  await expect(cards.nth(20)).toBeFocused();
  await expect(more).not.toBeInViewport();
});

test("automatic loading failure moves focus from More titles to Try again", async ({
  page,
}) => {
  const requested: number[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "https://api.themoviedb.org/3/discover/movie**",
    async (route) => {
      const number = Number(
        new URL(route.request().url()).searchParams.get("page"),
      );
      requested.push(number);
      if (number === 2) {
        await pending;
        return route.fulfill({ status: 503, json: {} });
      }
      return route.fulfill({
        json: {
          results: Array.from({ length: 20 }, (_, i) =>
            movie(number * 100 + i, `Title ${number}-${i}`),
          ),
          total_pages: 3,
        },
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const cards = page.locator(".catalog-grid .media-card");
  await expect(cards).toHaveCount(20);
  await cards.nth(12).focus();
  await expect.poll(() => requested).toEqual([1, 2]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-focus="browse-more"]')).toBeFocused();
  release();
  await expect(page.locator('[data-focus="browse-retry"]')).toBeFocused();
  await expect(cards).toHaveCount(20);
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

test("automatic loading keeps selection on failure and retries the same page", async ({
  page,
}) => {
  const requested: number[] = [];
  let fail = true;
  await page.route("https://api.themoviedb.org/3/discover/movie**", (route) => {
    const number = Number(
      new URL(route.request().url()).searchParams.get("page"),
    );
    requested.push(number);
    if (number === 2 && fail) {
      fail = false;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({
      json: {
        results: Array.from({ length: 20 }, (_, i) =>
          movie(number * 100 + i, `Title ${number}-${i}`),
        ),
        total_pages: 2,
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const cards = page.locator(".catalog-grid .media-card");
  await expect(cards).toHaveCount(20);
  await cards.nth(12).focus();
  const retry = page.locator('[data-focus="browse-retry"]');
  await expect(retry).toBeVisible();
  await expect(cards.nth(12)).toBeFocused();
  await cards.nth(13).focus();
  expect(requested).toEqual([1, 2]);
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(cards).toHaveCount(40);
  await expect(cards.nth(20)).toBeFocused();
  expect(requested).toEqual([1, 2, 2]);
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
        return route
          .fulfill({
            json: { results: [movie(2, "Obsolete result")], total_pages: 1 },
          })
          .catch(() => {});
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
  const cancelled = page.waitForEvent(
    "requestfailed",
    (request) =>
      request.url().includes("/discover/") &&
      request.url().includes("popularity.desc") &&
      request.url().includes("with_genres"),
  );
  await page.getByRole("button", { name: "Newest", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Details for Newest result" }),
  ).toBeVisible();
  await cancelled;
  release!();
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

test("initial page focus does not override a saving settings control", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.clock.install();
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (
      ...args: Parameters<typeof original>
    ) {
      const tx = original.apply(this, args);
      if (args[0] === "settings" && args[1] === "readwrite") {
        Object.defineProperty(tx, "oncomplete", {
          set(handler) {
            tx.addEventListener("complete", (event) => {
              (window as any).finishPreferenceSave = () =>
                handler.call(tx, event);
            });
          },
        });
      }
      return tx;
    };
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const provider = page.locator('[data-focus="settings-provider-native"]');
  await expect(provider).toBeVisible();
  await provider.click();
  await expect(provider).toBeDisabled();
  await expect(provider).not.toBeFocused();
  await page.clock.runFor(100);
  await expect(page.locator('[data-focus="settings-token"]')).not.toBeFocused();
  await page.evaluate(() => (window as any).finishPreferenceSave());
  await expect(provider).toBeFocused();
});
