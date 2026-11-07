import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";

/** Capture direct-host messages before the app boots. */
async function captureDirectMessages(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __directMessages: string[] }).__directMessages = [];
    (
      window as unknown as {
        cinesphereDirect: { postMessage: (message: string) => void };
      }
    ).cinesphereDirect = {
      postMessage: (message: string) =>
        (
          window as unknown as { __directMessages: string[] }
        ).__directMessages.push(message),
    };
  });
}

async function providerContexts(page: Page) {
  return page.evaluate(
    () =>
      (window as unknown as { __directMessages: string[] }).__directMessages
        .map((message) => JSON.parse(message))
        .filter((message) => message.kind === "provider-context") as Array<{
        launchId: string;
        nowPlaying: Record<string, unknown>;
        titleType: string;
        titleId: number;
        next: { season: number; episode: number } | null;
      }>,
  );
}

for (const provider of ["cinezo", "vidsrc"] as const) {
  test(`Direct Play opens ${provider} cursor mode automatically without other viewing modes`, async ({
    page,
  }) => {
    await page.addInitScript(() =>
      document.addEventListener("DOMContentLoaded", () => {
        const meta = document.createElement("meta");
        meta.name = "cinesphere-direct";
        document.head.append(meta);
      }),
    );
    const launches: string[] = [];
    await page.route("**/tv/provider", async (route) => {
      launches.push(route.request().postDataJSON().url);
      await route.fulfill({ json: { accepted: true } });
    });
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/commands", (route) =>
      route.fulfill({ json: { commands: [], paired: false } }),
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`[data-focus="settings-provider-${provider}"]`).click();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    await expect.poll(() => launches.length).toBe(1);
    expect(launches[0]).toBe(
      provider === "vidsrc"
        ? "https://vidsrc.buzz/embed/movie/693134?autoplay=true&nativeStream=1"
        : "https://www.cinezo.st/watch/movie/693134",
    );
    const bookmark = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const request = indexedDB.open("cinesphere", 1);
          request.onsuccess = () => {
            const db = request.result;
            const read = db
              .transaction("progress")
              .objectStore("progress")
              .get("movie:693134");
            read.onsuccess = () => {
              resolve(read.result);
              db.close();
            };
          };
        }),
    );
    expect(bookmark).toMatchObject({
      provider,
      seconds: 0,
      duration: 0,
      watched: false,
    });
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: /Watch fullscreen|Use native player/,
      }),
    ).toHaveCount(0);
  });
}

test("Back cancels a provider launch that has not opened yet", async ({
  page,
}) => {
  await asDirectHost(page);
  let releaseLaunch: (() => void) | undefined;
  const launchGate = new Promise<void>((resolve) => {
    releaseLaunch = resolve;
  });
  let started: (() => void) | undefined;
  const launchStarted = new Promise<void>((resolve) => {
    started = resolve;
  });
  const launches: Array<{ launchId: string }> = [];
  const cancellations: string[] = [];
  const host = {
    protocolVersion: 5,
    hostRevision: 4,
    pairing: null,
    pending: null,
    paired: false,
    mode: "app",
  };
  await page.route("**/tv/status", (route) => route.fulfill({ json: host }));
  await page.route("**/tv/commands", (route) =>
    route.fulfill({
      json: { commands: [], paired: false, hostRevision: host.hostRevision },
    }),
  );
  await page.route("**/tv/provider", async (route) => {
    launches.push(route.request().postDataJSON());
    started?.();
    await launchGate;
    try {
      await route.fulfill({ json: { accepted: true } });
    } catch {
      /* The page aborted the launch before the host accepted it. */
    }
  });
  await page.route("**/tv/provider/cancel", (route) => {
    cancellations.push(route.request().postDataJSON().launchId);
    releaseLaunch?.();
    return route.fulfill({ json: { cancelled: true } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await launchStarted;
  await page
    .getByRole("button", { name: "Back to details", exact: true })
    .click();
  await expect.poll(() => cancellations.length).toBe(1);
  expect(cancellations[0]).toBe(launches[0].launchId);
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
});

test("Direct cursor launch failure offers retry and Back without starting a preview", async ({
  page,
}) => {
  await asDirectHost(page);
  let attempts = 0;
  await page.route("**/tv/provider", (route) => {
    attempts++;
    return route.fulfill({
      status: attempts === 1 ? 503 : 200,
      json: { accepted: true },
    });
  });
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await page.clock.install();
  await page.locator('[data-focus="details-play"]').click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.clock.runFor(100);
  await expect(
    page.getByRole("button", { name: "Try again", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => attempts).toBe(2);
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
});

test("publishes the movie provider context with the launch id before opening VidSrc", async ({
  page,
}) => {
  await asDirectHost(page);
  await captureDirectMessages(page);
  const launches: Array<{ launchId: string; url: string }> = [];
  await page.route("**/tv/provider", async (route) => {
    launches.push(route.request().postDataJSON());
    await route.fulfill({ json: { accepted: true } });
  });
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await expect.poll(() => launches.length).toBe(1);
  const contexts = await providerContexts(page);
  expect(contexts).toHaveLength(1);
  expect(contexts[0].launchId).toBe(launches[0].launchId);
  expect(contexts[0].nowPlaying).toMatchObject({
    title: "Dune: Part Two",
    poster: "https://image.tmdb.org/t/p/w342/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
    type: "movie",
    season: null,
    episode: null,
    episodeTitle: null,
    hasNext: false,
  });
  expect(contexts[0].titleType).toBe("movie");
  expect(contexts[0].titleId).toBe(693134);
  expect(contexts[0].next).toBeNull();
});

test("publishes the series provider context with the next episode", async ({
  page,
}) => {
  await asDirectHost(page);
  await captureDirectMessages(page);
  const launches: Array<{ launchId: string; url: string }> = [];
  await page.route("**/tv/provider", async (route) => {
    launches.push(route.request().postDataJSON());
    await route.fulfill({ json: { accepted: true } });
  });
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
    route.fulfill({
      json: {
        id: 100088,
        name: "The Last of Us",
        first_air_date: "2023-01-01",
        genres: [],
        seasons: [
          { season_number: 1, name: "Season 1", episode_count: 3 },
          { season_number: 2, name: "Season 2", episode_count: 2 },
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
          episodes: [1, 2, 3].map((number) => ({
            id: season * 100 + number,
            episode_number: number,
            season_number: season,
            name: `Season ${season} episode ${number}`,
          })),
        },
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  // Episode 3 is the last of season 1. Provider Next resolves the following
  // season from its endpoint instead of the season-count summary.
  await page.locator('[data-focus="episode-3"]').click();
  await expect.poll(() => launches.length).toBe(1);
  const contexts = await providerContexts(page);
  expect(contexts).toHaveLength(1);
  expect(contexts[0].launchId).toBe(launches[0].launchId);
  expect(contexts[0].nowPlaying).toMatchObject({
    title: "The Last of Us",
    type: "tv",
    season: 1,
    episode: 3,
    episodeTitle: "Season 1 episode 3",
    hasNext: true,
  });
  expect(contexts[0].titleType).toBe("tv");
  expect(contexts[0].titleId).toBe(100088);
  expect(contexts[0].next).toEqual({ season: 2, episode: 1 });
});

test("launches the provider without next when the next season is unreachable", async ({
  page,
}) => {
  await asDirectHost(page);
  await captureDirectMessages(page);
  const launches: Array<{ launchId: string; url: string }> = [];
  await page.route("**/tv/provider", async (route) => {
    launches.push(route.request().postDataJSON());
    await route.fulfill({ json: { accepted: true } });
  });
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
    route.fulfill({
      json: {
        id: 100088,
        name: "The Last of Us",
        first_air_date: "2023-01-01",
        genres: [],
        seasons: [
          { season_number: 1, name: "Season 1", episode_count: 3 },
          { season_number: 2, name: "Season 2", episode_count: 2 },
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
      if (season !== 1) return route.abort();
      return route.fulfill({
        json: {
          episodes: [1, 2, 3].map((number) => ({
            id: season * 100 + number,
            episode_number: number,
            season_number: season,
            name: `Season ${season} episode ${number}`,
          })),
        },
      });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  await page.locator('[data-focus="episode-3"]').click();
  await expect.poll(() => launches.length).toBe(1);
  const contexts = await providerContexts(page);
  expect(contexts).toHaveLength(1);
  expect(contexts[0].launchId).toBe(launches[0].launchId);
  expect(contexts[0].nowPlaying).toMatchObject({
    title: "The Last of Us",
    type: "tv",
    season: 1,
    episode: 3,
    hasNext: false,
  });
  expect(contexts[0].next).toBeNull();
});

test("native readiness republishes the phone library after an early handover", async ({
  page,
}) => {
  await asDirectHost(page);
  await captureDirectMessages(page);
  await page.goto("/");
  await expect
    .poll(async () =>
      page.evaluate(() =>
        (
          window as unknown as { __directMessages: string[] }
        ).__directMessages.some((m) => JSON.parse(m).kind === "library"),
      ),
    )
    .toBe(true);
  await page.evaluate(() => {
    (window as unknown as { __directMessages: string[] }).__directMessages = [];
    window.dispatchEvent(new Event("cinesphere-native-ready"));
  });
  await expect
    .poll(async () =>
      page.evaluate(() =>
        (
          window as unknown as { __directMessages: string[] }
        ).__directMessages.some((m) => JSON.parse(m).kind === "library"),
      ),
    )
    .toBe(true);
});
