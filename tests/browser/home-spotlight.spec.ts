import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { catalog, demoEpisodes } from "../fixtures/catalog";

test("Home footer contains only the shortcut to Movies", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator(".collection-footer");
  await expect(footer).toHaveText("Browse movies");
  await expect(footer.locator(".brand")).toHaveCount(0);
  await footer.getByRole("button", { name: "Browse movies" }).click();
  await expect(
    page.getByRole("heading", { name: "Movies", exact: true }),
  ).toBeVisible();
});

for (const scale of [1, 2]) {
  test(`Home preserves the full spotlight and reveals resume progress on Down at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.route("https://image.tmdb.org/**", (route) => route.abort());
    await page.goto("/");
    const explore = page.locator('[data-focus="hero-details"]');
    await expect(explore).toBeFocused();
    await page.evaluate(async (media) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setPreferences({
        ...(await storage.preferences()),
        largeText: true,
      });
      await storage.setProgress({
        key: `movie:${media.id}`,
        media,
        seconds: 1800,
        duration: 7200,
        updatedAt: Date.now(),
      });
    }, catalog[4]);
    await page.reload();
    await expect(explore).toBeFocused();
    const card = page.getByRole("button", {
      name: `Resume ${catalog[4].title}`,
    });
    const hero = await page.locator(".hero").boundingBox();
    const shelf = await page.locator(".continue-shelf").boundingBox();
    expect(hero!.height).toBeCloseTo(810 * scale, 0);
    expect(shelf!.y).toBeGreaterThanOrEqual(hero!.y + hero!.height);
    await expect(
      page.getByRole("heading", { name: "Continue Watching" }),
    ).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("ArrowDown");
    await expect(card).toBeFocused();
    await expect(card).toBeInViewport({ ratio: 1 });
    await expect(card.locator(".card-meta")).toHaveText("90 min left");
    const title = await card.locator(".card-title").boundingBox();
    const meta = await card.locator(".card-meta").boundingBox();
    const track = await card.locator(".card-progress").boundingBox();
    const fill = await card.locator(".card-progress i").boundingBox();
    expect(title!.y + title!.height).toBeLessThan(meta!.y);
    expect(meta!.y + meta!.height).toBeLessThan(track!.y);
    expect(fill!.width / track!.width).toBeCloseTo(0.25);
    await page.keyboard.press("ArrowUp");
    await expect(explore).toBeFocused();
  });
}

test("a failed backdrop falls back to a contained poster without hiding the shelf", async ({
  page,
}) => {
  await page.route("https://image.tmdb.org/**", (route) =>
    route.request().url().includes("/original/")
      ? route.abort()
      : route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750"/>',
        }),
  );
  await page.goto("/");
  const poster = page.locator(".hero-poster");
  await expect(poster).toHaveCSS("object-fit", "contain");
  await expect(poster).toBeInViewport({ ratio: 1 });
  expect((await poster.boundingBox())!.height).toBeGreaterThan(680);
  await expect(page.locator(".shelf .card-art").first()).toBeInViewport();
  const actions = await page.locator(".hero .actions").boundingBox();
  const shelf = await page.locator(".shelf").first().boundingBox();
  expect(actions!.y + actions!.height).toBeLessThan(shelf!.y);
});

test("a pointer can save from a scrolled spotlight and the remote can remove", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".shelf .media-card").first()).toBeFocused();
  const save = page.locator('[data-focus="hero-save"]');
  await expect(save).toHaveAccessibleName("Add to My List");
  await save.click();
  await expect(save).toHaveAccessibleName("Remove from My List");
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(save).toHaveAccessibleName("Add to My List");
});

test("resume artwork uses stored landscapes, fetches missing ones and keeps a full-width poster on failure", async ({
  page,
}) => {
  const lookups: string[] = [];
  await page.route(
    /https:\/\/api\.themoviedb\.org\/3\/(movie|tv)\/\d+\?/,
    (route) => {
      const path = new URL(route.request().url()).pathname;
      lookups.push(path);
      if (path === "/3/movie/122")
        return route.fulfill({ status: 503, json: {} });
      return route.fulfill({
        json: {
          id: 157336,
          title: "Interstellar",
          backdrop_path: "/space.jpg",
        },
      });
    },
  );
  await page.route("https://image.tmdb.org/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750"><rect width="100%" height="100%" fill="white"/></svg>',
    }),
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    async ({ movies, episode }) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      for (const [index, media] of movies.entries()) {
        await storage.setProgress({
          key: media.type === "tv" ? `tv:${media.id}:1:2` : `movie:${media.id}`,
          media,
          episode: media.type === "tv" ? episode : undefined,
          seconds: 900,
          duration: 5400,
          updatedAt: Date.now() - index * 1000,
        });
      }
    },
    {
      movies: [catalog[0], catalog[11], catalog[4], catalog[2]],
      episode: { ...demoEpisodes[1], still: "/episode.jpg" },
    },
  );
  await page.reload();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const images = page.locator(".continue-item .artwork img");
  await expect(images).toHaveCount(4);
  await expect(images.nth(0)).toHaveAttribute(
    "src",
    new RegExp(catalog[0].backdrop! + "$"),
  );
  await expect(images.nth(1)).toHaveAttribute("src", /\/episode\.jpg$/);
  await expect(images.nth(3)).toHaveAttribute("src", /\/space\.jpg$/);
  await expect
    .poll(() => lookups.slice().sort())
    .toEqual(["/3/movie/122", "/3/movie/157336"]);
  await expect(images.nth(2)).toHaveAttribute(
    "src",
    new RegExp(catalog[4].poster! + "$"),
  );
  for (const image of await images.all()) {
    await expect(image).toHaveCSS("object-fit", "cover");
    await expect(image).toHaveCSS("mask-image", "none");
  }
  await expect(page.locator(".recovery-banner")).toHaveCount(0);
  await expect(
    page.locator(".continue-item .media-card").first(),
  ).toBeFocused();
});

test("a broken resume backdrop falls back to the poster without affecting progress", async ({
  page,
}) => {
  await page.route("https://image.tmdb.org/**", (route) =>
    route.request().url().endsWith("/broken.jpg")
      ? route.abort()
      : route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750"/>',
        }),
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    async (media) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setProgress({
        key: `movie:${media.id}`,
        media,
        seconds: 900,
        duration: 5400,
        updatedAt: Date.now(),
      });
    },
    { ...catalog[0], backdrop: "/broken.jpg" },
  );
  await page.reload();
  const card = page.getByRole("button", { name: "Resume Dune: Part Two" });
  await card.focus();
  await expect(card.locator("img")).toHaveAttribute(
    "src",
    `https://image.tmdb.org/t/p/w500${catalog[0].poster}`,
  );
  await expect(card).toHaveAccessibleDescription("75 min left");
  await expect(card).toBeFocused();
});

test("the spotlight prefers a localized logo and keeps its accessible title and focus", async ({
  page,
}) => {
  await page.goto("/");
  const explore = page.locator('[data-focus="hero-details"]');
  await expect(explore).toBeFocused();
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      language: "hu-HU",
    });
  });
  await page.route("**/movie/693134/images?**", (route) =>
    route.fulfill({
      json: {
        logos: [
          { iso_639_1: "en", file_path: "/english.png" },
          { iso_639_1: "hu", file_path: "/localized.png" },
        ],
      },
    }),
  );
  await page.route("**/w500/localized.png", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="150"/>',
    }),
  );
  await page.reload();
  const heading = page.getByRole("heading", {
    name: catalog[0].title,
    level: 1,
  });
  await expect(heading.locator(".spotlight-logo")).toBeInViewport({ ratio: 1 });
  await expect(heading.locator(".spotlight-title-text")).toBeHidden();
  await expect(explore).toBeFocused();
  await explore.click();
  const detailsTitle = page.locator(".detail-hero").getByRole("heading", {
    name: catalog[0].title,
    level: 1,
  });
  await expect(detailsTitle.locator(".spotlight-logo")).toBeInViewport({
    ratio: 1,
  });
  await expect(detailsTitle.locator(".spotlight-title-text")).toBeHidden();
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
});

test("a broken spotlight logo leaves the text title visible", async ({
  page,
}) => {
  await page.route("**/movie/693134/images?**", (route) =>
    route.fulfill({
      json: { logos: [{ iso_639_1: "en", file_path: "/broken.png" }] },
    }),
  );
  await page.route("**/w500/broken.png", (route) => route.abort());
  const failed = page.waitForEvent("requestfailed", (request) =>
    request.url().endsWith("/broken.png"),
  );
  await page.goto("/");
  await failed;
  await expect(page.locator(".hero h1")).toHaveText(catalog[0].title);
  await expect(page.locator(".spotlight-logo")).toBeHidden();
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator(".detail-hero h1")).toHaveText(catalog[0].title);
  await expect(page.locator(".spotlight-logo")).toBeHidden();
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
});
