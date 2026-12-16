import { expect } from "@playwright/test";
import { test } from "./fixtures";

const svg = (width: number, height: number, fill: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/></svg>`;

async function mockArtwork(
  page: import("@playwright/test").Page,
  fail: (url: string) => boolean = () => false,
) {
  await page.route("https://image.tmdb.org/**", (route) => {
    const url = route.request().url();
    if (fail(url)) return route.abort();
    const isBackdrop = url.includes("/w1280/");
    return route.fulfill({
      contentType: "image/svg+xml",
      body: svg(
        isBackdrop ? 1280 : 500,
        isBackdrop ? 720 : 170,
        isBackdrop ? "#243b55" : "#7b8fa3",
      ),
    });
  });
  await page.route("**/movie/693134/images?**", (route) =>
    route.fulfill({
      json: {
        logos: [
          { iso_639_1: "en", file_path: "/eYvF1LhPKuoBxOAmWjFTAK7EPWl.png" },
        ],
      },
    }),
  );
}

async function observeTransitions(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document);
    const state = window as unknown as {
      transitions: ViewTransition[];
      transitionReady: Promise<void>;
    };
    state.transitions = [];
    document.startViewTransition = ((update: () => void) => {
      const transition = start(update);
      state.transitions.push(transition);
      state.transitionReady = transition.ready;
      return transition;
    }) as typeof document.startViewTransition;
  });
}

async function holdTransition(page: import("@playwright/test").Page) {
  await page.evaluate(async () => {
    await (window as unknown as { transitionReady: Promise<void> })
      .transitionReady;
    document.getAnimations().forEach((animation) => animation.pause());
  });
  return page.evaluate(() =>
    document.getAnimations().map((animation) => ({
      duration: animation.effect?.getTiming().duration,
      frames: (animation.effect as KeyframeEffect).getKeyframes(),
    })),
  );
}

async function releaseTransitions(page: import("@playwright/test").Page) {
  await page.evaluate(async () => {
    document.getAnimations().forEach((animation) => animation.finish());
    await Promise.all(
      (window as unknown as { transitions: ViewTransition[] }).transitions.map(
        (transition) => transition.finished.catch(() => {}),
      ),
    );
  });
}

test("Details paints the backdrop as a dedicated image inside the gradient wrapper", async ({
  page,
}) => {
  await mockArtwork(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  const backdrop = page.locator(".details-page .detail-backdrop");
  await expect(backdrop).toHaveCount(1);
  await expect(backdrop).toHaveAttribute("data-media", "movie:693134");
  await expect(backdrop).toHaveAttribute(
    "src",
    /\/w1280\/o869RihWTdTyBcEZBjz0izvEsVf\.jpg$/,
  );
  await expect(backdrop).toHaveCSS("object-fit", "cover");
  await expect(page.locator(".detail-background")).toHaveCSS(
    "background-image",
    "none",
  );
});

test("Home spotlight shares its backdrop and logo with Details and back", async ({
  page,
}) => {
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.locator(".home-page .spotlight-logo[data-ready]"),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await expect(
    page.locator(".details-page .detail-backdrop.vt-shared-backdrop"),
  ).toHaveCount(1);
  await expect(
    page.locator(".details-page .spotlight-logo.vt-shared-title"),
  ).toHaveCount(1);
  const animations = await holdTransition(page);
  expect(
    animations.some(
      (animation) =>
        animation.duration === 240 &&
        animation.frames.some((frame) => "transform" in frame),
    ),
  ).toBe(true);
  expect(animations.some((animation) => animation.duration === 180)).toBe(true);
  await releaseTransitions(page);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(page.locator(".home-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".home-page .hero-backdrop.vt-shared-backdrop"),
  ).toHaveCount(1);
  await expect(
    page.locator(".home-page .spotlight-logo.vt-shared-title"),
  ).toHaveCount(1);
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  expect(
    await page
      .locator('[data-focus="hero-details"]')
      .evaluate((el) => el === document.activeElement),
  ).toBe(true);
  await releaseTransitions(page);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { transitions: unknown[] }).transitions.length,
    ),
  ).toBe(2);
});

test("a different-title card keeps the plain 180ms crossfade", async ({
  page,
}) => {
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="home-movie:414906"]')).toBeVisible();
  await page.locator('[data-focus="home-movie:414906"]').click();
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
  // Focus feedback on the newly focused Play button is an unrelated 130ms
  // box-shadow transition; only the page view transition speaks to the crossfade.
  const animations = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((animation) =>
        (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith(
          "::view-transition",
        ),
      )
      .map((animation) => animation.effect?.getTiming().duration),
  );
  expect(animations.length).toBeGreaterThan(0);
  expect(animations.every((duration) => duration === 180)).toBe(true);
  await releaseTransitions(page);
});

test("a scrolled Home skips shared elements on open and Back", async ({
  page,
}) => {
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator(".hero-backdrop")).toBeVisible();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator(".home-page").evaluate((el) => {
    el.scrollTop = 1000;
  });
  await expect(page.locator(".hero-backdrop")).not.toBeInViewport();
  await page
    .locator('[data-focus="home-movie:693134"]')
    .evaluate((el: HTMLElement) => el.click());
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      document
        .getAnimations()
        .map((animation) => animation.effect?.getTiming().duration),
    ),
  ).not.toContain(240);
  await releaseTransitions(page);

  await page.keyboard.press("Escape");
  await expect(page.locator(".home-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
  expect(
    await page.locator(".home-page").evaluate((el) => el.scrollTop),
  ).toBeGreaterThan(0);
  await releaseTransitions(page);
});

test("a scrolled Details skips shared elements on return and restores focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 360 });
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
  await holdTransition(page);
  await releaseTransitions(page);
  await page.locator(".details-page").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(
    page.locator(".details-page .detail-backdrop"),
  ).not.toBeInViewport();
  await expect(
    page.locator(".details-page .spotlight-logo"),
  ).not.toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(page.locator(".home-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await releaseTransitions(page);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
});

test("a failed logo leaves only the backdrop shared", async ({ page }) => {
  await mockArtwork(page, (url) =>
    url.includes("/w500/eYvF1LhPKuoBxOAmWjFTAK7EPWl.png"),
  );
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(page.locator(".home-page .spotlight-logo")).toHaveCount(1);
  await expect(
    page.locator(".home-page .spotlight-logo[data-ready]"),
  ).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".details-page .detail-backdrop.vt-shared-backdrop"),
  ).toHaveCount(1);
  await expect(page.locator(".vt-shared-title")).toHaveCount(0);
  await releaseTransitions(page);
});

test("a failed backdrop leaves only the logo shared", async ({ page }) => {
  await mockArtwork(page, (url) =>
    url.includes("/w1280/o869RihWTdTyBcEZBjz0izvEsVf.jpg"),
  );
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator(".hero-poster")).toBeVisible();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.locator(".home-page .spotlight-logo[data-ready]"),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(page.locator(".vt-shared-backdrop")).toHaveCount(0);
  await expect(
    page.locator(".details-page .spotlight-logo.vt-shared-title"),
  ).toHaveCount(1);
  await releaseTransitions(page);
});

test("a Details backdrop that fails after Home loaded is not shared", async ({
  page,
}) => {
  let backdropRequests = 0;
  await page.route("https://image.tmdb.org/**", (route) => {
    const url = route.request().url();
    const isBackdrop = url.includes("/w1280/");
    if (isBackdrop) {
      backdropRequests += 1;
      if (backdropRequests > 1) return route.abort();
    }
    return route.fulfill({
      contentType: "image/svg+xml",
      ...(isBackdrop ? { headers: { "cache-control": "no-store" } } : {}),
      body: svg(
        isBackdrop ? 1280 : 500,
        isBackdrop ? 720 : 170,
        isBackdrop ? "#243b55" : "#7b8fa3",
      ),
    });
  });
  await page.route("**/movie/693134/images?**", (route) =>
    route.fulfill({
      json: {
        logos: [
          { iso_639_1: "en", file_path: "/eYvF1LhPKuoBxOAmWjFTAK7EPWl.png" },
        ],
      },
    }),
  );
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(page.locator(".home-page .hero-backdrop")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".home-page .hero-backdrop")
        .evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
    )
    .toBe(true);
  await expect(
    page.locator(".home-page .spotlight-logo[data-ready]"),
  ).toBeVisible();
  // Clear the cache so the Details request reaches the route instead of
  // reusing the Home image from Chromium's memory cache.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.clearBrowserCache");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator(".details-page .detail-backdrop")
        .evaluate(
          (el: HTMLImageElement) => el.complete && el.naturalWidth === 0,
        ),
    )
    .toBe(true);
  expect(backdropRequests).toBeGreaterThan(1);
  await holdTransition(page);
  await expect(page.locator(".vt-shared-backdrop")).toHaveCount(0);
  await expect(
    page.locator(".details-page .spotlight-logo.vt-shared-title"),
  ).toHaveCount(1);
  await releaseTransitions(page);
});
