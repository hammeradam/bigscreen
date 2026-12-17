import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("typed search can be edited, cleared and used with the remote keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const field = page.getByRole("textbox", {
    name: "Search movies and TV shows",
  });
  await field.fill("dune");
  await expect(
    page.getByRole("button", { name: "Details for Dune: Part Two" }),
  ).toBeVisible();
  await field.press("Enter");
  await expect(
    page.locator('[data-focus="result-movie-693134"]'),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await field.fill("zzzz-no-title");
  await expect(
    page.getByRole("heading", { name: "No matching titles" }),
  ).toBeVisible();
  await page.locator('[data-focus="key-clear"]').click();
  await expect(field).toHaveValue("");
  const accents = page.getByRole("button", { name: "Accents", exact: true });
  await expect(accents).toHaveAttribute("aria-pressed", "false");
  await accents.click();
  await expect(accents).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("group", { name: "Accented characters", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(field).toBeFocused();
  await field.press("Enter");
  await expect(page.locator('[data-focus="key-À"]')).toBeFocused();
});

test("browse filters expose the selected category", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const all = page.locator('[data-focus="genre-All"]');
  await expect(all).toHaveAttribute("aria-pressed", "true");
  const genre = page
    .getByRole("group", { name: "Genre", exact: true })
    .getByRole("button")
    .nth(1);
  await genre.click();
  await expect(genre).toHaveAttribute("aria-pressed", "true");
  await expect(all).toHaveAttribute("aria-pressed", "false");
});

for (const scale of [1, 2]) {
  test(`header focus rings have breathing room at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const brand = page.locator(".topbar > .brand");
    await expect(brand).toBeVisible();
    await expect(
      page.getByRole("button", { name: "CineSphere home", exact: true }),
    ).toHaveCount(0);
    await brand.evaluate((element) => (element as HTMLElement).focus());
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const tabs = page.locator(".topbar nav button");
    for (let index = 1; index < (await tabs.count()); index++) {
      const previous = await tabs.nth(index - 1).boundingBox();
      const current = await tabs.nth(index).boundingBox();
      expect(current!.x - previous!.x - previous!.width).toBeGreaterThanOrEqual(
        23 * scale,
      );
    }
    for (const id of [
      "nav-home",
      "nav-movies",
      "nav-tv",
      "nav-list",
      "nav-search",
      "nav-settings",
    ]) {
      const control = page.locator(`[data-focus="${id}"]`);
      await control.focus();
      const spacing = await control.evaluate((element) => {
        const header = element.closest("header")!.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const ring =
          parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        return {
          top: box.top - ring - header.top,
          bottom: header.bottom - box.bottom - ring,
        };
      });
      expect(spacing.top).toBeGreaterThanOrEqual(11 * scale);
      expect(spacing.bottom).toBeGreaterThanOrEqual(11 * scale);
    }
  });
}

test("header controls retain readable contrast as remote focus arrives", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  for (const id of ["nav-search", "nav-settings"]) {
    const contrast = await page
      .locator(`[data-focus="${id}"]`)
      .evaluate((element) => {
        (element as HTMLElement).focus();
        const style = getComputedStyle(element);
        const channels = (color: string) => color.match(/[\d.]+/g)!.map(Number);
        const background = channels(style.backgroundColor);
        const base = channels(
          getComputedStyle(element.closest("header")!).backgroundColor,
        );
        const alpha = background[3] ?? 1;
        const luminance = (rgb: number[]) =>
          rgb.slice(0, 3).reduce((sum, channel, index) => {
            const value = channel / 255;
            return (
              sum +
              (value <= 0.04045
                ? value / 12.92
                : ((value + 0.055) / 1.055) ** 2.4) *
                [0.2126, 0.7152, 0.0722][index]
            );
          }, 0);
        const bg = luminance(
          background.map(
            (value, index) => value * alpha + base[index] * (1 - alpha),
          ),
        );
        const fg = luminance(channels(style.color));
        return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
      });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
});

test("settings focus keeps labels stationary and exposes toggle state", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const toggle = page.locator('[data-focus="settings-largeText"]');
  await toggle.scrollIntoViewIfNeeded();
  const label = toggle.locator("strong");
  const before = await label.boundingBox();
  await toggle.focus();
  const after = await label.boundingBox();
  expect(after!.x).toBe(before!.x);
  expect(after!.width).toBe(before!.width);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
});

test("larger text increases settings explanations and search guidance", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const explanation = page.locator(".setting-row small").first();
  const providerHelp = page.locator(".provider-setting .fine-print");
  const initial = await explanation.evaluate((element) =>
    parseFloat(getComputedStyle(element).fontSize),
  );
  const initialHelp = await providerHelp.evaluate((element) =>
    parseFloat(getComputedStyle(element).fontSize),
  );
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const hint = page.locator(".search-help");
  const initialHint = await hint.evaluate((element) =>
    parseFloat(getComputedStyle(element).fontSize),
  );
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-largeText"]').click();
  await expect(page.locator(".app")).toHaveClass(/large-text/);
  expect(
    await explanation.evaluate((element) =>
      parseFloat(getComputedStyle(element).fontSize),
    ),
  ).toBeGreaterThan(initial);
  expect(
    await providerHelp.evaluate((element) =>
      parseFloat(getComputedStyle(element).fontSize),
    ),
  ).toBeGreaterThan(initialHelp);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  expect(
    await hint.evaluate((element) =>
      parseFloat(getComputedStyle(element).fontSize),
    ),
  ).toBeGreaterThan(initialHint);
  const done = page.locator('[data-focus="key-done"]');
  await done.focus();
  await expect(done).toBeInViewport();
});

test("series season selection exposes its current state", async ({ page }) => {
  await page.route("https://api.themoviedb.org/3/tv/100088?**", (route) =>
    route.fulfill({
      json: {
        id: 100088,
        name: "The Last of Us",
        seasons: [1, 2].map((number) => ({
          season_number: number,
          name: `Season ${number}`,
          episode_count: 3,
        })),
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  const first = page.locator('[data-focus="season-1"]');
  const second = page.locator('[data-focus="season-2"]');
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(second).toHaveAttribute("aria-pressed", "false");
  await second.click();
  await expect(first).toHaveAttribute("aria-pressed", "false");
  await expect(second).toHaveAttribute("aria-pressed", "true");
});

for (const scale of [1, 2]) {
  test(`series without backdrop artwork puts episodes within the first screen at ${scale}×`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.goto("/");
    await page.getByRole("button", { name: "TV Shows", exact: true }).click();
    await page
      .getByRole("button", { name: "Details for The Last of Us", exact: true })
      .click();
    const episode = page.locator(".episode-card").first();
    await expect(episode).toBeVisible();
    const bounds = await episode.boundingBox();
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(
      page.viewportSize()!.height,
    );
  });
}

test("catalog recovery reserves space for the remote keyboard", async ({
  page,
}) => {
  await page.route("https://api.themoviedb.org/3/search/**", (route) =>
    route.fulfill({ status: 503, json: { status_message: "Unavailable" } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Search movies and TV shows" })
    .fill("unavailable");
  const banner = page.locator(".recovery-banner");
  await expect(banner).toBeVisible();
  const content = await page.locator(".search-page").boundingBox();
  const recovery = await banner.boundingBox();
  expect(content!.y + content!.height).toBeLessThanOrEqual(recovery!.y);
  const done = page.locator('[data-focus="key-done"]');
  await done.focus();
  await expect(done).toBeFocused();
  const button = await done.boundingBox();
  expect(button!.y + button!.height).toBeLessThanOrEqual(recovery!.y);
});

test("settings provider guidance follows the selection and language has context", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const providers = page.getByRole("group", {
    name: "Playback provider",
    exact: true,
  });
  await expect(providers).toBeVisible();
  const help = page.locator("#settings-provider-help");
  for (const [name, description] of [
    ["Native player", "saved video URL"],
    ["Cinezo player", "web-based player"],
    ["VidSrc web player", "unsandboxed"],
  ]) {
    const button = providers.getByRole("button", { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(help).toContainText(description);
    await expect(providers.getByRole("button", { pressed: true })).toHaveCount(
      1,
    );
    await expect(button).toBeFocused();
  }
  await expect(help).toContainText("unverified");
  const language = page.getByRole("button", {
    name: "Catalog language English",
    exact: true,
  });
  await language.click();
  await expect(
    page.getByRole("button", { name: "Catalog language Magyar", exact: true }),
  ).toBeFocused();
});

test("home keeps series visible when the movie feed is empty", async ({
  page,
}) => {
  await page.route(
    "https://api.themoviedb.org/3/trending/movie/week?**",
    (route) => route.fulfill({ json: { results: [], total_pages: 1 } }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "The Last of Us", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Explore series", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Trending this week", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "One more episode", exact: true }),
  ).toBeVisible();
});

test("an empty home catalog offers refresh and recovers spotlight focus", async ({
  page,
}) => {
  let empty = true;
  for (const path of ["trending/movie/week", "tv/popular"])
    await page.route(`https://api.themoviedb.org/3/${path}?**`, (route) =>
      empty
        ? route.fulfill({ json: { results: [], total_pages: 1 } })
        : route.fallback(),
    );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "No titles available", exact: true }),
  ).toBeVisible();
  const refresh = page.getByRole("button", {
    name: "Refresh catalog",
    exact: true,
  });
  await expect(refresh).toBeVisible();
  await expect(refresh).toBeFocused();
  empty = false;
  await refresh.click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
});

test("catalog refresh preserves deliberate header focus", async ({ page }) => {
  let empty = true;
  let finishRefresh!: () => void;
  const ready = new Promise<void>((resolve) => {
    finishRefresh = resolve;
  });
  for (const path of ["trending/movie/week", "tv/popular"])
    await page.route(
      `https://api.themoviedb.org/3/${path}?**`,
      async (route) => {
        if (empty)
          return route.fulfill({ json: { results: [], total_pages: 1 } });
        await ready;
        return route.fallback();
      },
    );
  await page.goto("/");
  const refresh = page.getByRole("button", {
    name: "Refresh catalog",
    exact: true,
  });
  await expect(refresh).toBeVisible();
  empty = false;
  await refresh.click();
  await expect(refresh).toHaveAttribute("aria-disabled", "true");
  const home = page.getByRole("button", { name: "Home", exact: true });
  await home.focus();
  finishRefresh();
  await expect(page.locator('[data-focus="hero-details"]')).toBeVisible();
  await expect(home).toBeFocused();
});
