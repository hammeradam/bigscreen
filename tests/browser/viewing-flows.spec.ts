import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
import { catalog, demoEpisodes } from "../fixtures/catalog";

test("watched status persists and Continue Watching can undo marking watched", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    async (media) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setProgress({
        key: "movie:693134",
        media,
        seconds: 60,
        duration: 120,
        updatedAt: Date.now(),
      });
    },
    catalog.find((m) => m.id === 693134)!,
  );
  await page.reload();
  await page.locator('[data-focus="continue-manage"]').click();
  await expect(
    page.locator('[data-focus="mark-movie:693134"]'),
  ).toHaveAccessibleName("Mark Dune: Part Two as watched");
  await page.locator('[data-focus="mark-movie:693134"]').click();
  await expect(
    page.getByRole("button", { name: "Undo marking watched", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".continue-shelf [role=status]")).toHaveText(
    "Marked Dune: Part Two as watched",
  );
  await expect(
    page.locator('[data-focus="continue-movie:693134"]'),
  ).toHaveCount(0);
  await page.locator('[data-focus="continue-undo"]').click();
  await expect(
    page.locator('[data-focus="remove-movie:693134"]'),
  ).toBeFocused();
  await page.locator('[data-focus="continue-manage"]').click();
  await page
    .getByRole("button", { name: "Details for Dune: Part Two", exact: true })
    .click();
  await page.locator('[data-focus="details-watched"]').click();
  await expect(page.locator('[data-focus="details-watched"]')).toHaveText(
    "Mark unwatched",
  );
  await page.reload();
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator('[data-focus="details-watched"]')).toHaveText(
    "Mark unwatched",
  );
});

test("undoing an episode completion restores its resume action and time left after reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    async ({ media, episode }) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setProgress({
        key: "tv:100088:1:1",
        media,
        episode,
        seconds: 160,
        duration: 1000,
        updatedAt: Date.now(),
      });
    },
    { media: catalog.find((m) => m.id === 100088)!, episode: demoEpisodes[0] },
  );
  await page.reload();
  await page.locator('[data-focus="continue-manage"]').click();
  await page.locator('[data-focus="mark-tv:100088:1:1"]').click();
  await page.getByRole("button", { name: "Undo marking watched" }).click();
  await expect(
    page.locator('[data-focus="remove-tv:100088:1:1"]'),
  ).toBeFocused();

  await page.reload();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  const episode = page.locator('[data-focus="episode-1"]');
  await expect(episode.locator(".episode-state")).toHaveText("14 min left");
  await expect(episode).toHaveAccessibleName(/^Resume season 1, episode 1/);
});

test("series restores the last season and continues into the next season", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  const show = catalog.find((m) => m.type === "tv")!;
  await page.evaluate(async (media) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setProgress({
      key: `tv:${media.id}:2:1`,
      media,
      episode: {
        id: 201,
        number: 1,
        season: 2,
        title: "Episode 1",
        overview: "",
        still: null,
      },
      seconds: 20,
      duration: 100,
      updatedAt: Date.now(),
    });
  }, show);
  await page.route(`https://api.themoviedb.org/3/tv/${show.id}?**`, (route) =>
    route.fulfill({
      json: {
        id: show.id,
        name: show.title,
        seasons: [
          { season_number: 1, name: "Season 1", episode_count: 1 },
          { season_number: 2, name: "Season 2", episode_count: 1 },
          { season_number: 3, name: "Season 3", episode_count: 1 },
        ],
      },
    }),
  );
  await page.route(
    `https://api.themoviedb.org/3/tv/${show.id}/season/*?**`,
    (route) => {
      const season = Number(
        new URL(route.request().url()).pathname.split("/").pop(),
      );
      return route.fulfill({
        json: {
          episodes: [
            {
              id: season * 100 + 1,
              episode_number: 1,
              season_number: season,
              name: `Season ${season} episode`,
              air_date: "2020-01-01",
            },
          ],
        },
      });
    },
  );
  await page.reload();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: `Details for ${show.title}`, exact: true })
    .click();
  await expect(page.locator('[data-focus="season-2"]')).toHaveClass(/selected/);
  await expect(page.locator('[data-focus="details-play"]')).toHaveText(
    "Continue S2 · E1",
  );
  await expect(page.locator(".episode-item button")).toHaveCount(1);
  await expect(page.locator('[data-focus^="watched-"]')).toHaveCount(0);
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    const entries = await storage.progress();
    const current = entries.find(
      (entry: import("../../src/types").Progress) =>
        entry.key === "tv:100088:2:1",
    )!;
    await storage.setProgress({ ...current, watched: true });
  });
  await page.reload();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: `Details for ${show.title}`, exact: true })
    .click();
  await expect(page.locator('[data-focus="details-play"]')).toHaveText(
    "Continue S3 · E1",
  );
  await page.locator('[data-focus="season-1"]').click();
  await expect(page.locator('[data-focus="details-play"]')).toHaveText(
    "Continue S3 · E1",
  );
});

test("playback setup cancels safely and tries the selected native player", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      playbackSetupComplete: false,
    });
  });
  await page.reload();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await expect(
    page.getByRole("dialog", { name: "Set up playback" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Set up playback" }),
  ).toHaveCount(0);
  await page.locator('[data-focus="details-play"]').click();
  const choices = page.getByRole("group", {
    name: "Playback provider",
    exact: true,
  });
  await expect(choices).toBeVisible();
  for (const provider of ["cinezo", "vidsrc", "native"]) {
    const choice = choices.locator(`[data-focus="setup-${provider}"]`);
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(choice).toBeFocused();
    await expect(choices.getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(choice).toHaveAccessibleDescription(/video URL|web player/);
  }
  await page.locator('[data-focus="setup-next"]').click();
  await page.locator('[data-focus="setup-previous"]').click();
  await expect(page.locator('[data-focus="setup-native"]')).toBeFocused();
  await page.locator('[data-focus="setup-next"]').click();
  await page.locator('[data-focus="setup-open"]').click();
  await expect(page.getByLabel("Video URL", { exact: true })).toBeVisible();
});

test("first-play setup describes native playback for capture providers on Direct", async ({
  page,
}) => {
  await asDirectHost(page);
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      playbackSetupComplete: false,
    });
  });
  await page.reload();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  const dialog = page.getByRole("dialog", { name: "Set up playback" });
  await expect(dialog).toBeVisible();
  const choices = page.getByRole("group", {
    name: "Playback provider",
    exact: true,
  });
  for (const provider of ["vidsrc", "vidlink", "vidy"]) {
    const choice = choices.locator(`[data-focus="setup-${provider}"]`);
    await choice.click();
    await expect(choice).toHaveAccessibleDescription(/native player/);
  }
  await expect(dialog).not.toContainText("external web player");
  const cinezo = choices.locator('[data-focus="setup-cinezo"]');
  await cinezo.click();
  await expect(cinezo).toHaveAccessibleDescription(/cursor mode/);
  await page.locator('[data-focus="setup-next"]').click();
  await expect(dialog).toContainText("full-screen cursor mode");
  await page.locator('[data-focus="setup-previous"]').click();
  await page.locator('[data-focus="setup-vidsrc"]').click();
  await page.locator('[data-focus="setup-next"]').click();
  await expect(dialog).toContainText("starts in the native player");
  await expect(dialog).not.toContainText("cursor mode");
});

test("rejected credentials offer recovery and retry loads the catalog", async ({
  page,
}) => {
  let reject = true;
  await page.route("https://api.themoviedb.org/3/trending/**", (route) =>
    reject ? route.fulfill({ status: 401, json: {} }) : route.fallback(),
  );
  await page.goto("/");
  await expect(page.locator(".home-page .empty-error")).toContainText(
    "Update it in Settings",
  );
  reject = false;
  await page.locator('[data-focus="catalog-retry"]').click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(page.locator(".recovery-banner")).toHaveCount(0);
  await page.context().setOffline(true);
  await expect(page.locator(".recovery-banner")).toContainText(
    "You’re offline",
  );
  await page.context().setOffline(false);
  await expect(page.locator(".recovery-banner")).toHaveCount(0);
});

test("TV details keep remote focus and do not play an empty season", async ({
  page,
}) => {
  await page.route(
    "https://api.themoviedb.org/3/tv/*/season/*?**",
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.fulfill({ json: { episodes: [] } });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page.locator(".catalog-grid .media-card").first().click();
  await expect(page.locator('[data-focus="details-episodes"]')).toBeFocused();
  await expect(page.locator('[data-focus="details-play"]')).toHaveText(
    "No next episode available",
  );
  await expect(page.locator('[data-focus="details-play"]')).toBeDisabled();
});

test("selected season survives recommendations and web-player Back", async ({
  page,
}) => {
  const show = catalog.find((m) => m.type === "tv" && m.id === 100088)!;
  await page.route(`https://api.themoviedb.org/3/tv/${show.id}?**`, (route) =>
    route.fulfill({
      json: {
        id: show.id,
        name: show.title,
        seasons: [1, 2, 3].map((number) => ({
          season_number: number,
          name: `Season ${number}`,
          episode_count: 1,
        })),
        recommendations: {
          results: [
            {
              id: 1396,
              title: "Breaking Bad",
              media_type: "tv",
              poster_path: null,
            },
          ],
        },
      },
    }),
  );
  await page.route(
    `https://api.themoviedb.org/3/tv/${show.id}/season/*?**`,
    (route) => {
      const season = Number(
        new URL(route.request().url()).pathname.split("/").pop(),
      );
      return route.fulfill({
        json: {
          episodes: [
            {
              id: season * 100 + 1,
              episode_number: 1,
              season_number: season,
              name: `Season ${season} episode`,
              air_date: "2020-01-01",
            },
          ],
        },
      });
    },
  );
  await page.route("https://vidsrc.buzz/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<h1>Provider fixture</h1>",
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: `Details for ${show.title}`, exact: true })
    .click();
  await page.locator('[data-focus="season-2"]').click();
  await expect(page.locator('[data-focus="season-2"]')).toHaveClass(/selected/);
  await page.locator('[data-focus="similar-tv:1396"]').click();
  await expect(
    page.getByRole("heading", { name: "Breaking Bad", exact: true }),
  ).toBeVisible();
  await page.locator('[data-focus="details-back"]').click();
  await expect(page.locator('[data-focus="season-2"]')).toHaveClass(/selected/);
  await page.locator('[data-focus="details-play"]').click();
  await expect(page.locator(".embed-content iframe")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="season-2"]')).toHaveClass(/selected/);
});

test("selecting a season keeps its focus and scroll position", async ({
  page,
}) => {
  const show = catalog.find((m) => m.type === "tv" && m.id === 100088)!;
  await page.route(`https://api.themoviedb.org/3/tv/${show.id}?**`, (route) =>
    route.fulfill({
      json: {
        id: show.id,
        name: show.title,
        seasons: [1, 2, 3].map((number) => ({
          season_number: number,
          name: `Season ${number}`,
          episode_count: 12,
        })),
      },
    }),
  );
  await page.route(
    `https://api.themoviedb.org/3/tv/${show.id}/season/*?**`,
    (route) => {
      const season = Number(
        new URL(route.request().url()).pathname.split("/").pop(),
      );
      return route.fulfill({
        json: {
          episodes: Array.from({ length: 12 }, (_, index) => ({
            id: season * 100 + index + 1,
            episode_number: index + 1,
            season_number: season,
            name: `Episode ${index + 1}`,
            air_date: "2020-01-01",
          })),
        },
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: `Details for ${show.title}`, exact: true })
    .click();
  await page.locator(".details-page").evaluate((element) => {
    element.scrollTop = 240;
  });
  // Focus and click without Playwright auto-scrolling the control to the top.
  await page.locator('[data-focus="season-2"]').evaluate((element) => {
    (element as HTMLElement).focus();
    (element as HTMLElement).click();
  });
  const scroll = await page
    .locator(".details-page")
    .evaluate((element) => element.scrollTop);
  await page.waitForTimeout(200);
  await expect(page.locator('[data-focus="season-2"]')).toBeFocused();
  // The new episode list may change layout, but the screen must not jump to
  // the top and re-focus the Back control.
  expect(
    await page
      .locator(".details-page")
      .evaluate((element) => element.scrollTop),
  ).toBe(scroll);
});
