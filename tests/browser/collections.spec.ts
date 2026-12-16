import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { catalog } from "../fixtures/catalog";

const reference = { id: 726871, name: "Dune Collection" };
const parts = [
  { id: 1000002, title: "Undated Dune" },
  { id: 1000001, title: "Dune: Part Three", release_date: "2026-12-18" },
  { id: 693134, title: "Dune: Part Two", release_date: "2024-02-27" },
  { id: 438631, title: "Dune", release_date: "2021-09-15" },
];

for (const width of [1920, 900]) {
  test(`collection shelf orders films, marks watched and opens details at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.route("https://api.themoviedb.org/3/movie/693134?**", (route) =>
      route.fulfill({
        json: {
          id: 693134,
          title: "Dune: Part Two",
          belongs_to_collection: reference,
        },
      }),
    );
    await page.route("https://api.themoviedb.org/3/movie/438631?**", (route) =>
      route.fulfill({
        json: {
          id: 438631,
          title: "Dune",
          belongs_to_collection: reference,
        },
      }),
    );
    let requests = 0;
    await page.route(
      "https://api.themoviedb.org/3/collection/726871?**",
      (route) => {
        requests++;
        return route.fulfill({ json: { ...reference, parts } });
      },
    );
    await page.goto("/");
    await page.evaluate(async (media) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setProgress({
        key: "movie:438631",
        media: { ...media, id: 438631, title: "Dune" },
        seconds: 100,
        duration: 100,
        watched: true,
        updatedAt: Date.now(),
      });
    }, catalog[0]);
    await page.reload();
    await page
      .getByRole("button", { name: "Details for Dune: Part Two", exact: true })
      .click();
    const shelf = page.locator(".shelf").filter({
      has: page.getByRole("heading", {
        name: "More in this collection",
        exact: true,
      }),
    });
    await expect(
      shelf.getByText("Dune Collection", { exact: true }),
    ).toBeVisible();
    const cards = shelf.getByRole("button");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toHaveAccessibleName("Details for Dune");
    await expect(cards.nth(1)).toHaveAccessibleName(
      "Details for Dune: Part Three",
    );
    await expect(cards.nth(2)).toHaveAccessibleName("Details for Undated Dune");
    await expect(cards.first()).toHaveAccessibleDescription(/2021.*Watched/);
    await cards.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(cards.nth(1)).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(cards.first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Dune", exact: true }),
    ).toBeVisible();
    await expect(
      shelf.getByRole("button", {
        name: "Details for Dune: Part Two",
        exact: true,
      }),
    ).toBeVisible();
    expect(requests).toBe(1);
  });
}

test("Down from the cast toggle enters a short collection shelf", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.route("https://api.themoviedb.org/3/movie/693134?**", (route) =>
    route.fulfill({
      json: {
        id: 693134,
        title: "Dune: Part Two",
        belongs_to_collection: reference,
        credits: {
          cast: Array.from({ length: 12 }, (_, index) => ({
            name: `Actor ${index}`,
            character: `Character ${index}`,
          })),
        },
        recommendations: {
          results: catalog
            .filter((movie) => movie.type === "movie" && movie.id !== 693134)
            .slice(0, 6)
            .map((movie) => ({
              id: movie.id,
              title: movie.title,
              media_type: "movie",
              poster_path: movie.poster,
            })),
        },
      },
    }),
  );
  await page.route(
    "https://api.themoviedb.org/3/collection/726871?**",
    (route) => route.fulfill({ json: { ...reference, parts } }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Details for Dune: Part Two", exact: true })
    .click();
  const shelf = page.locator(".shelf").filter({
    has: page.getByRole("heading", {
      name: "More in this collection",
      exact: true,
    }),
  });
  const cards = shelf.getByRole("button");
  await expect(cards).toHaveCount(3);
  await expect(page.locator('[data-focus="cast-expand"]')).toBeVisible();
  await page.locator('[data-focus="details-play"]').focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-focus="cast-expand"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(cards.nth(2)).toBeFocused();
});

test("collection failures offer a local retry without blocking movie details", async ({
  page,
}) => {
  await page.route("https://api.themoviedb.org/3/movie/693134?**", (route) =>
    route.fulfill({
      json: {
        id: 693134,
        title: "Dune: Part Two",
        belongs_to_collection: reference,
      },
    }),
  );
  let fail = true;
  await page.route(
    "https://api.themoviedb.org/3/collection/726871?**",
    (route) =>
      fail
        ? route.fulfill({ status: 503, json: {} })
        : route.fulfill({ json: { ...reference, parts } }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Details for Dune: Part Two", exact: true })
    .click();
  await expect(page.getByText("Couldn’t load this collection.")).toBeVisible({
    timeout: 15000,
  });
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeEnabled();
  fail = false;
  await page.locator('[data-focus="collection-retry"]').click();
  await expect(
    page.locator('[data-focus="collection-movie:438631"]'),
  ).toBeVisible();
});

test("titles outside collections and single-film collections have no collection shelf", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Details for The Batman", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "The Batman", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "More in this collection" }),
  ).toHaveCount(0);
  await page.locator('[data-focus="details-back"]').click();
  await page.route("https://api.themoviedb.org/3/movie/693134?**", (route) =>
    route.fulfill({
      json: {
        id: 693134,
        title: "Dune: Part Two",
        belongs_to_collection: reference,
      },
    }),
  );
  await page.route(
    "https://api.themoviedb.org/3/collection/726871?**",
    (route) => route.fulfill({ json: { ...reference, parts: [parts[2]] } }),
  );
  await page
    .getByRole("button", { name: "Details for Dune: Part Two", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Dune: Part Two", exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-focus="details-play"]')).toBeEnabled();
  await expect(
    page.getByRole("heading", { name: "More in this collection" }),
  ).toHaveCount(0);
});
