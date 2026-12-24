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
    const isBackdrop = url.includes("/original/");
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
    document.startViewTransition = () => {
      throw Error("Native transitions must not be used");
    };
    document.addEventListener("animationstart", (event) => {
      if (!(event as AnimationEvent).animationName.startsWith("page-motion-"))
        return;
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation instanceof CSSAnimation &&
            animation.animationName.startsWith("page-motion-"),
        )
        .forEach((animation) => animation.pause());
    });
  });
}

async function holdTransition(page: import("@playwright/test").Page) {
  await expect(page.locator("[data-page-motion]")).toHaveCount(1);
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter(
        (animation) =>
          animation instanceof CSSAnimation &&
          animation.animationName.startsWith("page-motion-"),
      )
      .map((animation) => ({
        duration: animation.effect?.getTiming().duration,
        frames: (animation.effect as KeyframeEffect).getKeyframes(),
      })),
  );
}

async function motionDurations(page: import("@playwright/test").Page) {
  return (await holdTransition(page)).map((animation) => animation.duration);
}

async function releaseTransitions(page: import("@playwright/test").Page) {
  await page.evaluate(() =>
    document
      .getAnimations()
      .filter(
        (animation) =>
          animation instanceof CSSAnimation &&
          animation.animationName.startsWith("page-motion-"),
      )
      .forEach((animation) => animation.finish()),
  );
  await expect(
    page.locator(
      ".page-motion-overlay, [data-page-motion], .page-motion-hidden",
    ),
  ).toHaveCount(0);
}

test("Home spotlight shares its backdrop layer and title logo with Details and back", async ({
  page,
}) => {
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.locator(".home-page .spotlight-logo[data-ready]"),
  ).toBeVisible();
  await expect(page.locator(".home-page .hero-visual")).toHaveAttribute(
    "data-media",
    "movie:693134",
  );
  await expect(page.locator(".home-page .hero-visual .hero-shade")).toHaveCount(
    1,
  );
  const originalBackdrop =
    "https://image.tmdb.org/t/p/original/o869RihWTdTyBcEZBjz0izvEsVf.jpg";
  await expect(page.locator(".home-page .hero-backdrop")).toHaveAttribute(
    "src",
    originalBackdrop,
  );
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await expect(page.locator(".details-page .detail-backdrop")).toHaveAttribute(
    "src",
    originalBackdrop,
  );
  await expect(
    page.locator(".details-page .detail-background.page-motion-hidden"),
  ).toHaveCount(1);
  await expect(page.locator(".detail-backdrop.page-motion-hidden")).toHaveCount(
    0,
  );
  await expect(
    page.locator(".details-page .detail-background .detail-shade"),
  ).toHaveCount(1);
  await expect(
    page.locator(".details-page .spotlight-logo.page-motion-hidden"),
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
  await expect(
    page.locator(
      ".page-motion-overlay [data-focus], .page-motion-overlay [id]",
    ),
  ).toHaveCount(0);
  await releaseTransitions(page);
  await expect(
    page.locator(".page-motion-overlay, .page-motion-hidden"),
  ).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(page.locator(".home-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".home-page .hero-visual.page-motion-hidden"),
  ).toHaveCount(1);
  await expect(
    page.locator(".home-page .spotlight-logo.page-motion-hidden"),
  ).toHaveCount(1);
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  expect(
    await page
      .locator('[data-focus="hero-details"]')
      .evaluate((el) => el === document.activeElement),
  ).toBe(true);
  await releaseTransitions(page);
  await expect(
    page.locator(".page-motion-overlay, .page-motion-hidden"),
  ).toHaveCount(0);
  await expect(
    page.locator(
      ".page-motion-overlay [data-focus], .page-motion-overlay [id]",
    ),
  ).toHaveCount(0);
});

test("a different-title card keeps the plain 180ms CSS fade", async ({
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
    page.locator(".page-motion-overlay, .page-motion-hidden"),
  ).toHaveCount(0);
  const animations = await motionDurations(page);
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
  await expect(page.locator(".hero-visual")).toBeVisible();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator(".home-page").evaluate((el) => {
    el.scrollTop = 1000;
  });
  await expect(page.locator(".home-page .spotlight-logo")).not.toBeInViewport();
  await page
    .locator('[data-focus="home-movie:693134"]')
    .evaluate((el: HTMLElement) => el.click());
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".page-motion-overlay, .page-motion-hidden"),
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
    page.locator(".page-motion-overlay, .page-motion-hidden"),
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
    page.locator(".page-motion-overlay, .page-motion-hidden"),
  ).toHaveCount(0);
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await releaseTransitions(page);
  await expect(
    page.locator(".page-motion-overlay, .page-motion-hidden"),
  ).toHaveCount(0);
});

test("a failed logo leaves the backdrop layer shared", async ({ page }) => {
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
    page.locator(".details-page .detail-background.page-motion-hidden"),
  ).toHaveCount(1);
  await expect(
    page.locator('.page-motion-new[data-motion-role="backdrop"]'),
  ).toHaveCount(0);
  await releaseTransitions(page);
});

test("a failed Home backdrop leaves only the logo shared", async ({ page }) => {
  await mockArtwork(page, (url) =>
    url.includes("/original/o869RihWTdTyBcEZBjz0izvEsVf.jpg"),
  );
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator(".hero-poster")).toBeVisible();
  await expect(page.locator(".home-page .hero-visual")).not.toHaveAttribute(
    "data-media",
    /.+/,
  );
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.locator(".home-page .spotlight-logo[data-ready]"),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator('.page-motion-new[data-motion-role="backdrop"]'),
  ).toHaveCount(0);
  await expect(
    page.locator(".details-page .spotlight-logo.page-motion-hidden"),
  ).toHaveCount(1);
  await releaseTransitions(page);
});

test("a Details backdrop that fails after Home loaded is not shared", async ({
  page,
}) => {
  let backdropRequests = 0;
  await page.route("https://image.tmdb.org/**", (route) => {
    const url = route.request().url();
    const isBackdrop = url.includes("/original/");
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
  await expect(
    page.locator('.page-motion-new[data-motion-role="backdrop"]'),
  ).toHaveCount(0);
  await expect(
    page.locator(".details-page .spotlight-logo.page-motion-hidden"),
  ).toHaveCount(1);
  await releaseTransitions(page);
});

for (const height of [1080, 2160]) {
  for (const largeText of [false, true]) {
    test(`CSS artwork moves between actual bounds at ${height}p, large text ${largeText}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: (height * 16) / 9, height });
      await mockArtwork(page);
      await observeTransitions(page);
      await page.goto("/");
      await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
      if (largeText) {
        await page
          .getByRole("button", { name: "Settings", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Larger interface text" })
          .click();
        await page.getByRole("button", { name: "Home", exact: true }).click();
      }
      await expect(
        page.locator(".home-page .spotlight-logo[data-ready]"),
      ).toBeVisible();
      const roles = [
        {
          role: "backdrop",
          from: ".home-page .hero-visual",
          to: ".details-page .detail-background",
        },
        {
          role: "title",
          from: ".home-page .spotlight-logo",
          to: ".details-page .spotlight-logo",
        },
      ];
      const before = await Promise.all(
        roles.map((role) => page.locator(role.from).boundingBox()),
      );
      await page
        .locator('[data-focus="hero-details"]')
        .evaluate((el: HTMLElement) => el.click());
      await holdTransition(page);
      await expect(
        page.locator(".page-motion-overlay .page-motion-old"),
      ).toHaveCount(roles.length);
      const geometry = await page.evaluate((roles) => {
        const overlay = document.querySelector(".page-motion-overlay")!;
        const animations = document
          .getAnimations()
          .filter(
            (a) =>
              a instanceof CSSAnimation &&
              a.animationName.startsWith("page-motion-"),
          );
        animations.forEach((a) => (a.currentTime = 0));
        const starts = roles.map((role) =>
          document
            .querySelector(`.page-motion-old[data-motion-role="${role.role}"]`)!
            .getBoundingClientRect()
            .toJSON(),
        );
        // Sample just before completion so normal animation-end cleanup cannot
        // remove the layer between the geometry reads.
        animations.forEach((a) => (a.currentTime = 239));
        const ends = roles.map((role) => ({
          actual: document
            .querySelector(`.page-motion-new[data-motion-role="${role.role}"]`)!
            .getBoundingClientRect()
            .toJSON(),
          target: document
            .querySelector(role.to)!
            .getBoundingClientRect()
            .toJSON(),
        }));
        return {
          starts,
          ends,
          hidden: overlay.getAttribute("aria-hidden"),
          controls: overlay.querySelectorAll("[data-focus], [id]").length,
        };
      }, roles);
      for (let i = 0; i < roles.length; i++) {
        for (const axis of ["x", "y", "width", "height"] as const) {
          expect(geometry.starts[i][axis]).toBeCloseTo(before[i]![axis], 0);
          expect(geometry.ends[i].actual[axis]).toBeCloseTo(
            geometry.ends[i].target[axis],
            0,
          );
        }
      }
      expect(geometry.hidden).toBe("true");
      expect(geometry.controls).toBe(0);
      await releaseTransitions(page);
      await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
    });
  }
}
