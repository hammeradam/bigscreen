import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("Home presents one recovery panel and restores spotlight focus after retry", async ({
  page,
}) => {
  let fail = true;
  await page.route("https://api.themoviedb.org/3/trending/**", (route) =>
    fail ? route.fulfill({ status: 503, json: {} }) : route.fallback(),
  );
  await page.goto("/");
  const retry = page.getByRole("button", { name: "Try again", exact: true });
  await expect(retry).toBeFocused();
  await expect(retry).toHaveClass(/primary/);
  await expect(
    page.getByRole("button", { name: "Connection settings", exact: true }),
  ).toHaveCount(1);
  await expect(page.locator(".recovery-banner")).toHaveCount(0);
  await page.screenshot({
    path: "artifacts/couch-remote/home-recovery-fixed.png",
    animations: "disabled",
  });
  fail = false;
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
});

test("Right from the keyboard edge enters results with the title below the artwork", async ({
  page,
}) => {
  const title = "The Lord of the Rings: The Fellowship of the Ring";
  await page.route("https://api.themoviedb.org/3/search/**", (route) =>
    route.fulfill({
      json: {
        results: route.request().url().includes("/search/movie")
          ? [{ id: 120, title, release_date: "2001-01-01" }]
          : [],
        total_pages: 1,
      },
    }),
  );
  await page.goto("/");
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      largeText: true,
    });
  });
  await page.reload();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Search movies and TV shows" })
    .fill("lord");
  const card = page.getByRole("button", {
    name: `Details for ${title}`,
    exact: true,
  });
  await expect(card).toBeVisible();
  await page.locator('[data-focus="key-A"]').focus();
  const before = await card.boundingBox();
  for (let step = 0; step < 6; step++) await page.keyboard.press("ArrowRight");
  await expect(card).toBeFocused();
  const fullTitle = card.locator(".card-title");
  await expect(fullTitle).toBeVisible();
  await expect(fullTitle).toHaveText(title);
  const artwork = (await card.locator(".card-art").boundingBox())!;
  const caption = (await fullTitle.boundingBox())!;
  expect(caption.y).toBeGreaterThanOrEqual(artwork.y + artwork.height);
  await expect(card.locator(".card-art .card-focus-title")).toHaveCount(0);
  expect(await card.boundingBox()).toEqual(before);
  await page.screenshot({
    path: "artifacts/couch-remote/search-focus-fixed.png",
    animations: "disabled",
  });
});

for (const year of ["", "2024"]) {
  test(`Movie Details only renders available metadata (${year || "empty"})`, async ({
    page,
  }) => {
    await page.route("https://api.themoviedb.org/3/movie/693134?**", (route) =>
      route.fulfill({
        json: {
          id: 693134,
          title: "Dune: Part Two",
          release_date: year ? `${year}-01-01` : "",
        },
      }),
    );
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByText("A synopsis is not available for this title yet."),
    ).toBeVisible();
    await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
    const metadata = page.locator(".details-page .metadata");
    if (year) {
      await expect(metadata.locator("span")).toHaveCount(1);
      await expect(metadata).toHaveText(year);
    } else {
      await expect(metadata).toHaveCount(0);
      await page.screenshot({
        path: "artifacts/couch-remote/movie-metadata-fixed.png",
        animations: "disabled",
      });
    }
  });
}

test("recent searches persist, rerun with the remote and can be cleared", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByRole("button", { name: "Search", exact: true });
  const input = page.getByRole("textbox", {
    name: "Search movies and TV shows",
  });
  await search.click();
  await input.fill("dune");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await search.click();
  await expect(
    page.getByRole("heading", { name: "Recent searches" }),
  ).toBeVisible();
  await page.locator('[data-focus="key-F"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("button", { name: "dune", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(input).toHaveValue("dune");
  await expect(
    page.getByRole("button", { name: "Details for Dune: Part Two" }),
  ).toBeFocused();
  await input.fill("");
  await page.getByRole("button", { name: "Clear recent searches" }).click();
  await expect(input).toBeFocused();
  await page.reload();
  await search.click();
  await expect(
    page.getByRole("heading", { name: "Recent searches" }),
  ).toHaveCount(0);
});
