import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("leaving TV details stops the next-episode scan from loading more seasons", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const seasonsRequested: number[] = [];
  await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
    route.fulfill({
      json: {
        id: 100088,
        name: "The Last of Us",
        genres: [],
        seasons: [1, 2, 3].map((season_number) => ({
          season_number,
          name: `Season ${season_number}`,
          episode_count: 1,
        })),
      },
    }),
  );
  await page.route(
    "https://api.themoviedb.org/3/tv/100088/season/*?**",
    async (route) => {
      const season = Number(
        new URL(route.request().url()).pathname.split("/").pop(),
      );
      seasonsRequested.push(season);
      if (season === 2) await pending;
      await route.fulfill({ json: { episodes: [] } }).catch(() => {});
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  await expect.poll(() => seasonsRequested.includes(2)).toBe(true);
  const cancelled = page.waitForEvent("requestfailed", (request) =>
    request.url().includes("/season/2?"),
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".browse-heading h1")).toHaveText("TV Shows");
  await cancelled;
  release();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(seasonsRequested).not.toContain(3);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
});

test("selected season and continuation share one pending season request", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route(
    "https://api.themoviedb.org/3/tv/100088/season/1?**",
    async (route) => {
      requests++;
      await pending;
      await route.fulfill({ json: { episodes: [] } }).catch(() => {});
    },
  );
  try {
    await page.goto("/");
    await page.getByRole("button", { name: "TV Shows", exact: true }).click();
    await page
      .getByRole("button", { name: "Details for The Last of Us", exact: true })
      .click();
    await expect.poll(() => requests).toBeGreaterThan(0);
    await expect(
      page.getByText("Loading title details…", { exact: true }),
    ).toHaveCount(0);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    expect(requests).toBe(1);
  } finally {
    release();
  }
});
