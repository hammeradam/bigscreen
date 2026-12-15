import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { catalog, demoEpisodes } from "../fixtures/catalog";

test("resume dialog separates actions and formats an hour-long saved position", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(async (media) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setProgress({
      key: "movie:693134",
      media,
      seconds: 3661,
      duration: 7200,
      updatedAt: Date.now(),
    });
    await storage.setSource({
      key: "movie:693134",
      url: "https://media.test/resume.mp4",
    });
  }, catalog[0]);
  await page.reload();
  const card = page.locator('[data-focus="continue-movie:693134"]');
  await card.click();
  const dialog = page.getByRole("dialog", {
    name: "Continue watching",
    exact: true,
  });
  await expect(
    dialog.getByText("Saved at 1:01:01", { exact: true }),
  ).toBeVisible();
  const buttons = dialog.getByRole("button");
  const boxes = await buttons.evaluateAll((nodes) =>
    nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    }),
  );
  expect(boxes[1].top - boxes[0].bottom).toBeGreaterThanOrEqual(12);
  await expect(buttons.first()).toHaveClass(/primary/);
  await page.screenshot({ path: "artifacts/continue-resume-dialog.png" });
  await page.keyboard.press("ArrowDown");
  await expect(
    dialog.getByRole("button", { name: "Start over", exact: true }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(card).toBeFocused();
});

test("Manage enters removal controls and Done restores the shelf card", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(async (media) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setProgress({
      key: "movie:693134",
      media,
      seconds: 60,
      duration: 120,
      updatedAt: Date.now(),
    });
  }, catalog[0]);
  await page.reload();
  await page.getByRole("button", { name: "Manage Continue Watching" }).click();
  await expect(
    page.locator('[data-focus="remove-movie:693134"]'),
  ).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Resume Dune: Part Two", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("heading", {
      name: "Continue Watching",
      exact: true,
    }),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByRole("button", { name: "Done managing Continue Watching" }),
  ).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: "artifacts/continue-manage-layout.png" });
  await page
    .getByRole("button", { name: "Done managing Continue Watching" })
    .click();
  await expect(
    page.locator('[data-focus="continue-movie:693134"]'),
  ).toBeFocused();
});

test("Continue Watching removal supports Undo and persists without deleting sources", async ({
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
      await storage.setSource({
        key: "movie:693134",
        url: "https://media.test/resume.mp4",
      });
    },
    catalog.find((m) => m.id === 693134)!,
  );
  await page.reload();
  await page.getByRole("button", { name: "Manage Continue Watching" }).click();
  const width = await page
    .locator(".continue-item .media-card")
    .evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(300);
  await page.screenshot({ path: "artifacts/continue-watching.png" });
  await page
    .getByRole("button", {
      name: "Remove Dune: Part Two from Continue Watching",
    })
    .click();
  await expect(page.locator('[data-focus="continue-manage"]')).toBeFocused();
  await expect(
    page.locator('[data-focus="continue-movie:693134"]'),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Undo removal" }).click();
  await expect(
    page.locator('[data-focus="remove-movie:693134"]'),
  ).toBeFocused();
  await page.locator('[data-focus="remove-movie:693134"]').click();
  await expect(page.locator('[data-focus="continue-manage"]')).toBeFocused();
  await page.reload();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Manage Continue Watching" }),
  ).toHaveCount(0);
  const source = await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    return storage.source("movie:693134");
  });
  expect(source?.url).toBe("https://media.test/resume.mp4");
});

test("unknown duration offers resume without inventing a remaining time", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(async (media) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setProgress({
      key: "movie:693134",
      media,
      seconds: 60,
      duration: 0,
      updatedAt: Date.now(),
    });
  }, catalog[0]);
  await page.reload();
  const card = page.locator('[data-focus="continue-movie:693134"]');
  await expect(card.locator(".card-meta")).toHaveText("Resume playback");
  await expect(card).toHaveAccessibleDescription("Resume playback");
  await expect(card.locator(".card-progress")).toHaveCount(0);
});

test("saved catalog cards describe their media and saved state", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(async (media) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.save(media);
  }, catalog[0]);
  await page.reload();
  const card = page.locator('[data-focus="home-movie:693134"]');
  await expect(card).toHaveAccessibleName("Details for Dune: Part Two");
  await expect(card).toHaveAccessibleDescription("2024 · Movie In My List");
});

test("episode cards explain watched and unknown-duration resume states", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    async ({ media, episodes }) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      for (let i = 0; i < 2; i++)
        await storage.setProgress({
          key: `tv:${media.id}:1:${i + 1}`,
          media,
          episode: episodes[i],
          seconds: 60,
          duration: 0,
          watched: i === 0,
          updatedAt: Date.now(),
        });
    },
    { media: catalog.find((m) => m.id === 100088)!, episodes: demoEpisodes },
  );
  await page.reload();
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  const first = page.locator('[data-focus="episode-1"]');
  const second = page.locator('[data-focus="episode-2"]');
  await expect(first.locator(".episode-state")).toHaveText("Watched");
  await expect(first).toHaveAccessibleName(
    "Play season 1, episode 1: When You’re Lost in the Darkness",
  );
  await expect(first).toHaveAccessibleDescription("81 min · Watched");
  await expect(second.locator(".episode-state")).toHaveText("Resume playback");
  await expect(second.locator(".card-progress")).toHaveCount(0);
  await expect(second).toHaveAccessibleName(
    "Resume season 1, episode 2: Infected",
  );
});

test("long Continue Watching feedback wraps and keeps Undo reachable", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  const title = "An exceptionally long movie title ".repeat(12);
  await page.evaluate(
    async ({ media, title }) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setProgress({
        key: "movie:693134",
        media: { ...media, title },
        seconds: 60,
        duration: 120,
        updatedAt: Date.now(),
      });
    },
    { media: catalog[0], title },
  );
  await page.reload();
  await page.evaluate(() =>
    document.querySelector(".app")!.classList.add("large-text"),
  );
  await page.getByRole("button", { name: "Manage Continue Watching" }).click();
  await page.locator('[data-focus="remove-movie:693134"]').click();
  const feedback = page.locator(".continue-feedback");
  await expect(feedback.getByRole("status")).toHaveText(
    `Removed ${title}`.trim(),
  );
  const dimensions = await feedback.getByRole("status").evaluate((node) => ({
    height: node.clientHeight,
    line: Number.parseFloat(getComputedStyle(node).fontSize) * 1.6,
    clipped: node.scrollWidth > node.clientWidth,
  }));
  expect(dimensions.clipped).toBe(false);
  expect(dimensions.height).toBeGreaterThan(dimensions.line);
  await page.getByRole("button", { name: "Undo removal" }).click();
  await expect(
    page.locator('[data-focus="remove-movie:693134"]'),
  ).toBeFocused();
});

for (const scale of [1, 2]) {
  test(`Continue Watching shows episode names and a focused play cue at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.route("https://image.tmdb.org/**", (route) => route.abort());
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const media = catalog.find((item) => item.id === 100088)!;
    const episode = {
      ...demoEpisodes[0],
      title: "When You’re Lost in the Darkness — a very long episode name",
    };
    await page.evaluate(
      async ({ media, episode }) => {
        const { storage } = await import("/src/lib/" + "storage.ts");
        await storage.setPreferences({
          ...(await storage.preferences()),
          largeText: true,
        });
        const now = Date.now();
        for (let number = 1; number <= 2; number++) {
          await storage.setProgress({
            key: `tv:${media.id}:1:${number}`,
            media,
            episode: {
              ...episode,
              number,
              title: number === 1 ? episode.title : "",
            },
            seconds: 1800,
            duration: 7200,
            updatedAt: now - number,
          });
        }
      },
      { media, episode },
    );
    await page.reload();
    const named = page.locator('[data-focus="continue-tv:100088:1:1"]');
    const unnamed = page.locator('[data-focus="continue-tv:100088:1:2"]');
    await expect(named.locator(".card-episode-title")).toHaveText(
      episode.title,
    );
    await expect(named).toHaveAccessibleDescription(
      `${episode.title} S1 · E1 · 90 min left`,
    );
    await expect(unnamed.locator(".card-episode-title")).toHaveCount(0);
    await expect(unnamed.locator(".card-meta")).toHaveText(
      "S1 · E2 · 90 min left",
    );
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(named).toBeFocused();
    await expect(named.locator(".resume-play")).toHaveCSS("opacity", "1");
    await expect(unnamed.locator(".resume-play")).toHaveCSS("opacity", "0");
    const title = (await named.locator(".card-title").boundingBox())!;
    const name = (await named.locator(".card-episode-title").boundingBox())!;
    const meta = (await named.locator(".card-meta").boundingBox())!;
    const progress = (await named.locator(".card-progress").boundingBox())!;
    const play = (await named.locator(".resume-play").boundingBox())!;
    expect(play.y + play.height).toBeLessThan(title.y);
    expect(title.y + title.height).toBeLessThan(name.y);
    expect(name.y + name.height).toBeLessThan(meta.y);
    expect(meta.y + meta.height).toBeLessThan(progress.y);
    await page.keyboard.press("ArrowRight");
    await expect(unnamed).toBeFocused();
    await expect(named.locator(".resume-play")).toHaveCSS("opacity", "0");
    await expect(unnamed.locator(".resume-play")).toHaveCSS("opacity", "1");
  });
}
