import { expect } from "@playwright/test";
import { test } from "./fixtures";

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

    await expect(page.getByText("Pedro Pascal, Bella Ramsey")).toBeVisible();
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
