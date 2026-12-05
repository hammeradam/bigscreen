import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

const focus = (page: Page, id: string) => page.locator(`[data-focus="${id}"]`);

async function openSeries(page: Page) {
  await page.route("https://image.tmdb.org/**", (route) => route.abort());
  await page.route(
    "https://api.themoviedb.org/3/tv/100088/season/*?**",
    (route) =>
      route.fulfill({
        json: {
          episodes: Array.from({ length: 10 }, (_, index) => ({
            id: index + 1,
            episode_number: index + 1,
            name: `Episode ${index + 1}`,
            air_date: "2020-01-01",
            runtime: 48,
          })),
        },
      }),
  );
  await page.goto("/");
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      playbackProvider: "native",
      playbackSetupComplete: true,
    });
    await storage.setSource({
      key: "tv:100088:1:8",
      url: "https://media.test/episode.mp4",
    });
  });
  await page.reload();
  await focus(page, "nav-tv").focus();
  await page.keyboard.press("Enter");
  await focus(page, "browse-tv:100088").waitFor();
}

test("episode selection and playback failure return to the same card and scroll", async ({
  page,
}) => {
  let playbackRequests = 0;
  await page.route("https://media.test/episode.mp4", (route) => {
    playbackRequests++;
    return route.abort();
  });
  await openSeries(page);
  await focus(page, "browse-tv:100088").focus();
  await page.keyboard.press("Enter");
  await expect(focus(page, "episode-1")).toBeAttached();
  await expect(focus(page, "details-episodes")).toBeFocused();
  await expect(focus(page, "details-play")).toBeEnabled();
  await page.keyboard.press("ArrowLeft");
  await expect(focus(page, "details-play")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(focus(page, "details-episodes")).toBeFocused();
  await page.screenshot({
    path: "artifacts/couch-remote/after-series.png",
    animations: "disabled",
  });
  await page.keyboard.press("Enter");
  await expect(focus(page, "episode-1")).toBeFocused();
  await expect(focus(page, "episode-1")).toBeInViewport({ ratio: 1 });
  for (let i = 1; i < 8; i++) await page.keyboard.press("ArrowRight");
  await expect(focus(page, "episode-8")).toBeFocused();
  const positions = () =>
    page.evaluate(() => ({
      top: document.querySelector(".details-page")!.scrollTop,
      left: document.querySelector(".episode-track")!.scrollLeft,
    }));
  const before = await positions();
  expect(before.top).toBeGreaterThan(0);
  expect(before.left).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await expect(focus(page, "player-retry")).toBeFocused();
  await page.screenshot({
    path: "artifacts/couch-remote/after-playback-error.png",
    animations: "disabled",
  });
  const recovery = page.getByRole("dialog", { name: "Playback interrupted" });
  await expect(recovery).toContainText("Season 1 · Episode 8");
  await page.keyboard.press("Enter");
  await expect.poll(() => playbackRequests).toBe(2);
  await expect(focus(page, "player-retry")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(focus(page, "player-edit")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(focus(page, "player-leave")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(focus(page, "episode-8")).toBeFocused();
  expect(await positions()).toEqual(before);
  await page.keyboard.press("Escape");
  await expect(focus(page, "browse-tv:100088")).toBeFocused();
});

test("series shortcut reaches the selected season while episodes load or fail", async ({
  page,
}) => {
  await openSeries(page);
  await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
    route.fulfill({
      json: {
        id: 100088,
        name: "The Last of Us",
        seasons: [1, 2].map((number) => ({
          season_number: number,
          name: `Season ${number}`,
          episode_count: 1,
        })),
      },
    }),
  );
  let recover = false;
  let finishRequest!: () => void;
  const waitForSeason = new Promise<void>((resolve) => {
    finishRequest = resolve;
  });
  await page.route(
    "https://api.themoviedb.org/3/tv/100088/season/*?**",
    async (route) => {
      if (new URL(route.request().url()).pathname.endsWith("/1")) {
        await waitForSeason;
        await route.fulfill({ json: { episodes: [] } });
      } else if (recover) {
        await route.fulfill({ json: { episodes: [] } });
      } else {
        await route.fulfill({ status: 503, json: {} });
      }
    },
  );
  await focus(page, "browse-tv:100088").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Loading episodes…")).toBeVisible();
  await expect(focus(page, "details-episodes")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(focus(page, "season-1")).toBeFocused();
  finishRequest();
  await expect(page.getByText("No episode information yet")).toBeVisible();
  await expect(focus(page, "season-1")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(focus(page, "season-2")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(focus(page, "episode-retry")).toBeVisible();
  await focus(page, "details-episodes").focus();
  await page.keyboard.press("Enter");
  await expect(focus(page, "episode-retry")).toBeFocused();
  recover = true;
  await page.keyboard.press("Enter");
  await expect(page.getByText("No episode information yet")).toBeVisible();
  await expect(focus(page, "season-2")).toBeFocused();
});
