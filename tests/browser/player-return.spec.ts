import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";

test.beforeEach(async ({ page }) => {
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
});

for (const type of ["movie", "tv"] as const) {
  test(`Direct Back reload restores the playing ${type} details without reopening playback`, async ({
    page,
  }) => {
    await asDirectHost(page);
    let launches = 0;
    await page.route("**/tv/provider", (route) => {
      launches++;
      return route.fulfill({ json: { accepted: true } });
    });
    if (type === "tv")
      await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
        route.fulfill({
          json: {
            id: 100088,
            name: "The Last of Us",
            first_air_date: "2023-01-01",
            genres: [],
            seasons: [
              { season_number: 1, name: "Season 1", episode_count: 9 },
              { season_number: 2, name: "Season 2", episode_count: 7 },
            ],
          },
        }),
      );
    await page.goto("/");
    if (type === "movie") {
      await page.locator('[data-focus="hero-details"]').click();
      await page.locator('[data-focus="details-play"]').click();
    } else {
      await page.getByRole("button", { name: "TV Shows", exact: true }).click();
      await page
        .getByRole("button", {
          name: "Details for The Last of Us",
          exact: true,
        })
        .click();
      await page.locator('[data-focus="season-2"]').click();
      await page.locator('[data-focus="episode-2"]').click();
    }
    await expect.poll(() => launches).toBe(1);
    await page.route("https://www.cinezo.st/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<p>Provider playback</p>",
      }),
    );
    await page.goto("https://www.cinezo.st/watch/movie/693134");
    await page.goto("/?playerReturn=1");
    await expect(page.locator(".details-page h1")).toHaveText(
      type === "movie" ? "Dune: Part Two" : "The Last of Us",
    );
    await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
    if (type === "tv")
      await expect(page.locator('[data-focus="season-2"]')).toHaveClass(
        /selected/,
      );
    expect(launches).toBe(1);
    await expect(page).not.toHaveURL(/playerReturn/);
    await page.reload();
    await expect(page.locator(".home-page")).toBeVisible();
  });
}

test("missing return context falls back safely to Home", async ({ page }) => {
  await page.goto("/?playerReturn=1");
  await expect(page.locator(".home-page")).toBeVisible();
  await expect(page).not.toHaveURL(/playerReturn/);
});

test("damaged optional return metadata cannot crash the details screen", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() =>
    sessionStorage.setItem(
      "cinesphere-player-return",
      JSON.stringify({
        media: {
          id: 693134,
          type: "movie",
          title: "Dune: Part Two",
          overview: "A film",
          year: "2024",
          genres: [],
          rating: "bad",
          seasons: {},
          cast: 42,
          recommendations: "bad",
          poster: {},
          backdrop: [],
        },
      }),
    ),
  );
  await page.goto("/?playerReturn=1");
  await expect(page.locator(".details-page h1")).toHaveText("Dune: Part Two");
});

test("a provider next marker opens the next episode in VidSrc", async ({
  page,
}) => {
  await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
    route.fulfill({
      json: {
        id: 100088,
        name: "The Last of Us",
        first_air_date: "2023-01-01",
        genres: [],
        seasons: [
          { season_number: 1, name: "Season 1", episode_count: 9 },
          { season_number: 2, name: "Season 2", episode_count: 7 },
        ],
      },
    }),
  );
  await page.route(
    "https://api.themoviedb.org/3/tv/100088/season/*",
    (route) => {
      const season = Number(
        new URL(route.request().url()).pathname.split("/").pop(),
      );
      return route.fulfill({
        json: {
          episodes:
            season === 2
              ? [
                  {
                    id: 206,
                    episode_number: 6,
                    season_number: 2,
                    name: "Kin",
                  },
                ]
              : [],
        },
      });
    },
  );
  await page.route("https://vidsrc.buzz/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<p>Provider playback</p>",
    }),
  );
  await page.goto("/?playerReturn=1&next=tv:100088:2:6");
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    /vidsrc\.buzz\/embed\/tv\/100088\/2\/6/,
  );
  await expect(page.locator(".embed-page h2")).toHaveText("The Last of Us");
  await expect(page).not.toHaveURL(/next=/);
  await expect(page).not.toHaveURL(/playerReturn/);
});

test("a malformed next marker is ignored and boots to Home", async ({
  page,
}) => {
  await page.goto("/?playerReturn=1&next=tv:100088:0:6");
  await expect(page.locator(".home-page")).toBeVisible();
  await expect(page).not.toHaveURL(/next=/);
});
