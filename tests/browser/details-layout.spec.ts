import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { catalog, demoEpisodes } from "../fixtures/catalog";

for (const [section, title] of [
  ["Movies", "Dune: Part Two"],
  ["TV Shows", "The Last of Us"],
]) {
  test(`${section} details start with the title without a promotional label`, async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: section, exact: true }).click();
    await page
      .getByRole("button", { name: `Details for ${title}`, exact: true })
      .click();
    await expect(page.locator(".detail-hero > h1:first-child")).toBeVisible();
  });
}

for (const width of [1920, 900]) {
  test(`season actions open in an anchored popover with larger text at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
      route.fulfill({
        json: {
          id: 100088,
          name: "The Last of Us",
          credits: {
            cast: [{ name: "Pedro Pascal" }, { name: "Bella Ramsey" }],
          },
        },
      }),
    );
    await page.route(
      "https://api.themoviedb.org/3/tv/100088/season/1?**",
      (route) =>
        route.fulfill({
          json: {
            episodes: Array.from({ length: 8 }, (_, index) => ({
              id: index + 1,
              episode_number: index + 1,
              name: index ? `Episode ${index + 1}` : "A long episode title",
              air_date: "2026-01-01",
              runtime: 60,
            })),
          },
        }),
    );
    await page.goto("/");
    await page.getByRole("button", { name: "TV Shows", exact: true }).click();
    await page
      .getByRole("button", { name: "Details for The Last of Us", exact: true })
      .click();
    await page
      .locator(".app")
      .evaluate((app) => app.classList.add("large-text"));

    await expect(page.getByText("Pedro Pascal", { exact: true })).toBeVisible();
    await expect(page.getByText("Bella Ramsey", { exact: true })).toBeVisible();
    const watch = page.getByRole("button", {
      name: "Mark aired watched",
      exact: true,
    });
    const unwatch = page.getByRole("button", {
      name: "Mark aired unwatched",
      exact: true,
    });
    const undo = page.getByRole("button", { name: "Undo change" });
    const firstEpisode = page.getByRole("button", {
      name: "Play season 1, episode 1: A long episode title",
      exact: true,
    });

    const trigger = page.getByRole("button", {
      name: "Season actions",
      exact: true,
    });
    const dialog = page.getByRole("region", { name: "Season actions" });
    await expect(watch).toHaveCount(0);
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(watch).toBeFocused();
    const anchor = (await trigger.boundingBox())!;
    const panel = (await dialog.boundingBox())!;
    expect(panel.y).toBeGreaterThan(anchor.y + anchor.height);
    expect(panel.y - anchor.y - anchor.height).toBeLessThan(30);
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    for (const action of [watch, unwatch]) {
      await expect(action).toBeInViewport({ ratio: 1 });
    }
    await page.evaluate(async () => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      const save = storage.setSeasonWatched;
      storage.setSeasonWatched = async (
        ...args: Parameters<
          typeof import("../../src/lib/storage").storage.setSeasonWatched
        >
      ) => {
        await new Promise<void>((resolve) => {
          (
            window as typeof window & { finishSeasonSave?: () => void }
          ).finishSeasonSave = resolve;
        });
        return save(...args);
      };
    });
    await watch.click();
    await expect(watch).toHaveAttribute("aria-disabled", "true");
    await expect(unwatch).toHaveAttribute("aria-disabled", "true");
    await expect(watch).toBeFocused();
    await expect(dialog).toBeVisible();
    await page.evaluate(() => {
      (
        window as typeof window & { finishSeasonSave?: () => void }
      ).finishSeasonSave?.();
    });
    await expect(undo).toBeVisible();
    await expect(firstEpisode).toHaveAccessibleDescription("60 min · Watched");
    await undo.click();
    await expect(firstEpisode).toHaveAccessibleDescription("60 min");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(firstEpisode).toBeVisible();
    await trigger.click();
    await trigger.click();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.locator(".detail-hero h1").click();
    await expect(dialog).toHaveCount(0);
  });
}

for (const scale of [1, 2]) {
  test(`all twelve seasons remain reachable across the full selector at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
      route.fulfill({
        json: {
          id: 100088,
          name: "The Last of Us",
          vote_average: 8.5,
          vote_count: 105,
          seasons: Array.from({ length: 12 }, (_, index) => ({
            season_number: index + 1,
            name: `Season ${index + 1}`,
            episode_count: 1,
          })),
          recommendations: {
            results: [{ id: 1399, name: "Game of Thrones", media_type: "tv" }],
          },
        },
      }),
    );
    await page.goto("/");
    await page.locator('[data-focus="home-tv:100088"]').click();
    await expect(page.locator(".rating")).toHaveText("8.5");
    await expect(page.getByText("From TMDB", { exact: true })).toHaveCount(0);
    const track = page.getByRole("group", { name: "Season", exact: true });
    const row = page.locator(".episodes > .section-heading");
    const trackBox = (await track.boundingBox())!;
    const rowBox = (await row.boundingBox())!;
    expect(
      Math.abs(trackBox.x + trackBox.width - rowBox.x - rowBox.width),
    ).toBeLessThan(2 * scale);
    const first = track.getByRole("button", { name: "Season 1", exact: true });
    const last = track.getByRole("button", { name: "Season 12", exact: true });
    await first.focus();
    for (let season = 2; season <= 12; season++)
      await page.keyboard.press("ArrowRight");
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 1 });
    const clearance = await last.evaluate((element) => {
      const track = element.parentElement!.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const ring =
        parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      return {
        left: bounds.left - ring - track.left,
        right: track.right - bounds.right - ring,
      };
    });
    expect(clearance.left).toBeGreaterThanOrEqual(0);
    expect(clearance.right).toBeGreaterThanOrEqual(0);
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await expect(last).toHaveAttribute("aria-pressed", "true");
  });
}

test("episode number badges clear the progress bar", async ({ page }) => {
  await page.route("https://image.tmdb.org/**", (route) => route.abort());
  await page.goto("/");
  const media = catalog.find((item) => item.id === 100088)!;
  await page.evaluate(
    async ({ media, episode }) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setProgress({
        key: `tv:${media.id}:1:1`,
        media,
        episode,
        seconds: 1800,
        duration: 7200,
        updatedAt: Date.now(),
      });
    },
    { media, episode: { ...demoEpisodes[0], number: 1 } },
  );
  await page.reload();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  const card = page.locator('[data-focus="episode-1"]');
  await card.scrollIntoViewIfNeeded();
  for (const largeText of [false, true]) {
    await page
      .locator(".app")
      .evaluate((app, on) => app.classList.toggle("large-text", on), largeText);
    const number = (await card.locator(".episode-number").boundingBox())!;
    const progress = (await card.locator(".card-progress").boundingBox())!;
    expect(number.y + number.height).toBeLessThanOrEqual(progress.y);
  }
});
