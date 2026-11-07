import { expect, type Route } from "@playwright/test";
import { test } from "./fixtures";
import { readFile } from "node:fs/promises";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-native"]').click();
  await expect(
    page.locator('[data-focus="settings-provider-native"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Home", exact: true }).click();
});
async function serveVideo(route: Route, fixture: Buffer) {
  const range = route
    .request()
    .headers()
    .range?.match(/bytes=(\d+)-(\d*)/);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2]
    ? Math.min(Number(range[2]), fixture.length - 1)
    : fixture.length - 1;
  await route.fulfill({
    status: range ? 206 : 200,
    contentType: "video/mp4",
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Accept-Ranges": "bytes",
      ...(range
        ? { "Content-Range": `bytes ${start}-${end}/${fixture.length}` }
        : {}),
    },
    body: fixture.subarray(start, end + 1),
  });
}
for (const viewportSize of [
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
]) {
  test(`returning from TV shows to either featured action scrolls Home to the top at ${viewportSize.width}×${viewportSize.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewportSize);
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const viewport = page.locator(".home-page");
    for (const action of ["hero-details", "hero-save"]) {
      await page.locator(`[data-focus="${action}"]`).focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(page.locator(":focus")).toHaveAttribute(
        "data-focus",
        /^home-tv:/,
      );
      expect(await viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      for (let step = 0; step < 30; step++) {
        await page.keyboard.press("Shift+Tab");
        if (
          await page
            .locator(`[data-focus="${action}"]`)
            .evaluate((el) => el === document.activeElement)
        )
          break;
      }
      await expect(page.locator(`[data-focus="${action}"]`)).toBeFocused();
      await expect.poll(() => viewport.evaluate((el) => el.scrollTop)).toBe(0);
    }
  });
}
test("remote can open details, save a film and retain it across reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Dune: Part Two", exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus="details-save"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "In My List", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.reload();
  await page
    .getByRole("button", { name: "My List", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Details for Dune: Part Two" }),
  ).toBeVisible();
});
test("on-screen keyboard searches and back closes one level at a time", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator('[data-focus="key-A"]')).toBeFocused();
  for (const key of ["D", "U", "N", "E"])
    await page.locator(`[data-focus="key-${key}"]`).click();
  await expect(
    page.getByRole("heading", { name: "Results for “dune”" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Details for Dune: Part Two" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("region", { name: "On-screen keyboard" }),
  ).not.toBeVisible();
  await expect(page.locator('[data-focus="search-input"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
});
test("play opens a real source form, rejects unsafe URLs and retains focus in dialog", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await page.locator('[data-focus="details-play"]').click();
  await expect(
    page.getByRole("dialog", { name: "Playback source" }),
  ).toBeVisible();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("http://example.org/video.mp4");
  await page.getByRole("button", { name: "Play / resume" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "HTTPS",
  );
  await page.locator('[data-focus="source-cancel"]').focus();
  await page.keyboard.press("ArrowRight");
  expect(
    await page
      .locator("[data-focus-scope]")
      .evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
});
test("settings persist and live TMDB catalog uses a bearer token", async ({
  page,
}) => {
  await page.route("https://api.themoviedb.org/3/**", async (route) => {
    // Reload may fetch with the existing connection before the user replaces it.
    if (route.request().headers().authorization === "Bearer fixture-token")
      return route.fallback();
    expect(route.request().headers().authorization).toBe("Bearer test-token");
    if (route.request().url().endsWith("/authentication"))
      return route.fulfill({ json: { success: true } });
    await route.fulfill({
      json: {
        total_pages: 1,
        genres: [],
        results: [
          {
            id: 1,
            title: "Connected movie",
            name: "Connected series",
            overview: "A connected catalog.",
            release_date: "2026-01-01",
            poster_path: null,
            backdrop_path: null,
          },
        ],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("TMDB Read Access Token").fill("test-token");
  await page.getByRole("button", { name: "Save connection" }).click();
  await expect(page.getByText("TMDB configured")).toBeVisible();
  await page
    .getByRole("button", { name: "Reduce motion", exact: false })
    .click();
  await expect(page.locator(".app")).toHaveClass(/reduce-motion/);
  await page.reload();
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Details for Connected movie" }),
  ).toBeVisible();
});
test("series exposes real season controls and starter episodes", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Episodes", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /When You’re Lost in the Darkness/ }),
  ).toBeVisible();
});
test("home renders cleanly and captures the implementation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://127.0.0.1:4173/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src https:; media-src https: blob:;",
      },
    });
  });
  await page.goto("http://127.0.0.1:4173/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(page.locator(".hero h1")).toHaveCSS("font-size", "80px");
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "artifacts/cinesphere-home.png" });
  expect(errors).toEqual([]);
});
test("a real video plays, pauses, and saves playback progress in IndexedDB", async ({
  page,
}) => {
  const fixture = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/flower.mp4", (route) =>
    serveVideo(route, fixture),
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("https://media.test/flower.mp4");
  await page.getByRole("button", { name: "Play / resume" }).click();
  await expect(page.locator("video")).toBeVisible();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeGreaterThan(1);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
  ).toBe(true);
  // Remote media keys must work while an app control has focus.
  await page.locator('[data-focus="player-toggle"]').focus();
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 415 })),
  );
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
    )
    .toBe(false);
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 19 })),
  );
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const r = indexedDB.open("cinesphere", 1);
            r.onerror = () => reject(r.error);
            r.onsuccess = () => {
              const req = r.result
                .transaction("progress")
                .objectStore("progress")
                .get("movie:693134");
              req.onsuccess = () => resolve(req.result?.seconds || 0);
            };
          }),
      ),
    )
    .toBeGreaterThan(1);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "Dune: Part Two", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Resume", exact: true }),
  ).toBeVisible();
});
test("up next only appears for a configured next source and its countdown can be cancelled", async ({
  page,
}) => {
  const fixture = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/flower.mp4", (route) =>
    serveVideo(route, fixture),
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const r = indexedDB.open("cinesphere", 1);
        r.onerror = () => reject(r.error);
        r.onsuccess = () => {
          const tx = r.result.transaction("sources", "readwrite");
          tx.objectStore("sources").put(
            { key: "tv:100088:1:2", url: "https://media.test/flower.mp4" },
            "tv:100088:1:2",
          );
          tx.oncomplete = () => resolve();
        };
      }),
  );
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  await page
    .getByRole("button", { name: /When You’re Lost in the Darkness/ })
    .click();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("https://media.test/flower.mp4");
  await page.getByRole("button", { name: "Play / resume" }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.readyState),
    )
    .toBeGreaterThan(1);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 0.2;
  });
  await expect(
    page.getByRole("button", { name: "Play next", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Starts in \d+ seconds/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Up next", exact: true }),
  ).toContainText("Infected");
  await expect(
    page.getByRole("button", { name: "Play next", exact: true }),
  ).toHaveAccessibleDescription(/Season 1.*Episode 2.*Infected/);
  await page.getByRole("button", { name: "Stay here" }).click();
  await expect(page.getByRole("button", { name: "Play again" })).toBeFocused();
  await expect(page.getByText(/Starts in \d+ seconds/)).not.toBeVisible();
});

for (const scale of [1, 2]) {
  test(`TV layout fills the viewport and scales controls at ${scale}×`, async ({
    page,
  }) => {
    await page.route("https://image.tmdb.org/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750"><rect width="500" height="750" fill="#24374a"/></svg>',
      }),
    );
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.goto("/");
    await expect(page.locator(".hero h1")).toHaveCSS(
      "font-size",
      `${80 * scale}px`,
    );
    const artwork = page.locator(".shelf .card-art").first();
    await expect(artwork.locator("img")).toBeVisible();
    const artBounds = await artwork.boundingBox();
    expect(artBounds!.width).toBeGreaterThan(250 * scale);
    expect(artBounds!.width).toBeLessThan(270 * scale);
    expect(artBounds!.height / artBounds!.width).toBeCloseTo(3 / 2, 3);
    await expect(artwork.locator("img")).toHaveCSS("object-fit", "contain");
    const bounds = await page.locator(".home-page").boundingBox();
    expect(bounds).not.toBeNull();
    expect(Math.abs(bounds!.y + bounds!.height - 1080 * scale)).toBeLessThan(1);
    const icon = await page
      .locator('[data-focus="hero-details"] svg')
      .boundingBox();
    expect(icon!.width).toBeCloseTo(24 * scale, 0);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const settings = await page.locator(".settings-page").boundingBox();
    expect(settings!.y + settings!.height).toBeLessThanOrEqual(
      1080 * scale + 1,
    );
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    const modal = page.getByRole("dialog", { name: "Playback source" });
    await expect(modal).toBeVisible();
    const dialog = await modal.boundingBox();
    expect(dialog!.width).toBeCloseTo(900 * scale, 0);
    expect(dialog!.y).toBeGreaterThanOrEqual(0);
    expect(dialog!.y + dialog!.height).toBeLessThanOrEqual(1080 * scale);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "TV Shows", exact: true }).click();
    await page
      .getByRole("button", { name: "Details for The Last of Us", exact: true })
      .click();
    const episodeArt = page.locator(".episode-card .card-art").first();
    const episodeBounds = await episodeArt.boundingBox();
    expect(episodeBounds!.height / episodeBounds!.width).toBeCloseTo(9 / 16, 3);
    await expect(episodeArt.locator(".artwork-fallback")).toBeVisible();
  });
}

test("saving a settings preference does not jump focus to the token field", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(120);
  const language = page.locator('[data-focus="settings-language"]');
  await language.click();
  await expect(language).toHaveText("Magyar");
  await page.waitForTimeout(250);
  await expect(page.locator('[data-focus="settings-token"]')).not.toBeFocused();
});

test("source validation points to the invalid field without a duplicate banner", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  const video = page.getByLabel("Video URL", { exact: true });
  const subtitle = page.locator('[data-focus="source-subtitle"]');
  const play = page.locator('[data-focus="source-play"]');
  await video.fill("http://media.test/video.mp4");
  await play.click();
  await expect(video).toHaveAttribute("aria-invalid", "true");
  await expect(video).toBeFocused();
  await expect(video).toHaveAttribute("aria-describedby", "source-error");
  await expect(page.locator(".error-banner")).toHaveCount(0);
  await video.fill("https://media.test/video.mp4");
  await subtitle.fill("ftp://media.test/subtitles.vtt");
  await play.click();
  await expect(video).toHaveAttribute("aria-invalid", "false");
  await expect(subtitle).toHaveAttribute("aria-invalid", "true");
  await expect(subtitle).toBeFocused();
  await expect(subtitle).toHaveAttribute("aria-describedby", "source-error");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "HTTPS",
  );
  await expect(page.locator(".error-banner")).toHaveCount(0);
});
