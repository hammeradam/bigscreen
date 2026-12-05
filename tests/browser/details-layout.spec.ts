import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const width of [1920, 900]) {
  test(`season actions clear the episode focus area at ${width}px`, async ({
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
      name: "Mark aired episodes watched",
      exact: true,
    });
    const unwatch = page.getByRole("button", {
      name: "Mark aired episodes unwatched",
      exact: true,
    });
    const undo = page.getByRole("button", { name: "Undo season change" });
    const firstEpisode = page.getByRole("button", {
      name: "Play season 1, episode 1: A long episode title",
      exact: true,
    });

    const expectClearance = async () => {
      const card = (await firstEpisode.boundingBox())!;
      for (const action of await watch.or(unwatch).or(undo).all()) {
        const bounds = (await action.boundingBox())!;
        // The button outline reaches 9px and the artwork ring reaches 6px.
        expect(card.y - (bounds.y + bounds.height)).toBeGreaterThan(15);
        expect(bounds.x + bounds.width).toBeLessThan(width);
      }
    };

    await expect(firstEpisode).toBeVisible();
    await expectClearance();
    await watch.focus();
    await page.keyboard.press("ArrowDown");
    await expect(firstEpisode).toBeFocused();
    await watch.click();
    await expect(undo).toBeVisible();
    await expect(firstEpisode).toHaveAccessibleDescription("60 min · Watched");
    await expectClearance();
    await undo.click();
    await expect(firstEpisode).toHaveAccessibleDescription("60 min");
  });
}
