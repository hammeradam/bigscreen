import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { catalog } from "../fixtures/catalog";

const movie = catalog.find((media) => media.type === "movie")!;
const show = catalog.find((media) => media.type === "tv")!;

async function saveTitles(
  page: import("@playwright/test").Page,
  titles = [movie, show],
) {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeVisible();
  await page.evaluate(async (items) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    for (const media of items) await storage.save(media);
  }, titles);
  await page.reload();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "My List", exact: true })
    .click();
}

test("My List filters with the remote and restores the chosen filter and card on Back", async ({
  page,
}) => {
  await saveTitles(page);
  const filters = page.getByRole("group", { name: "Filter saved titles" });
  const cards = page.locator(".catalog-grid .media-card");
  await expect(cards).toHaveCount(2);
  await filters.getByRole("button", { name: "Movies", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAccessibleName(`Details for ${movie.title}`);
  await expect(page.locator(".title-count")).toHaveText("1 of 2 titles");
  await page.keyboard.press("ArrowRight");
  await expect(
    filters.getByRole("button", { name: "TV Shows", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(cards).toHaveAccessibleName(`Details for ${show.title}`);
  await cards.click();
  await page.locator('[data-focus="details-back"]').click();
  await expect(
    filters.getByRole("button", { name: "TV Shows", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(1);
  await expect(cards).toBeFocused();
  await filters
    .getByRole("button", { name: "All titles", exact: true })
    .click();
  await expect(cards).toHaveCount(2);
});

test("an empty My List category offers a focused return to all saved titles", async ({
  page,
}) => {
  await saveTitles(page, [movie]);
  await page
    .getByRole("group", { name: "Filter saved titles" })
    .getByRole("button", { name: "TV Shows", exact: true })
    .click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "No saved TV shows", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Show all titles", exact: true })
    .click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "All titles", exact: true }),
  ).toBeFocused();
  await page.reload();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "My List", exact: true })
    .click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(1);
});

for (const remaining of [false, true]) {
  test(`Back after unsaving a title focuses ${remaining ? "the retained filter" : "Explore movies"}`, async ({
    page,
  }) => {
    await saveTitles(page, remaining ? [movie, show] : [show]);
    const filters = page.getByRole("group", { name: "Filter saved titles" });
    await filters
      .getByRole("button", { name: "TV Shows", exact: true })
      .click();
    await page
      .getByRole("button", { name: `Details for ${show.title}`, exact: true })
      .click();
    await page.locator('[data-focus="details-save"]').click();
    await expect(
      page.locator('[data-focus="details-save"]'),
    ).toHaveAccessibleName("My List");
    await page.keyboard.press("Escape");
    const next = remaining
      ? filters.getByRole("button", { name: "TV Shows", exact: true })
      : page.getByRole("button", { name: "Explore movies", exact: true });
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    if (remaining) await expect(next).toBeFocused();
    else
      await expect(
        page.getByRole("heading", { name: "Movies", exact: true }),
      ).toBeVisible();
  });
}
