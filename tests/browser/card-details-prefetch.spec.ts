import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const trigger of ["focus", "hover"] as const) {
  test(`${trigger} warms Details, logo and tint after dwelling and reuses them on open`, async ({
    page,
  }) => {
    let details = 0;
    let logos = 0;
    let samples = 0;
    await page.route("**/movie/414906?**", (route) => {
      details++;
      return route.fulfill({
        json: {
          id: 414906,
          title: "The Batman",
          genres: [],
          poster_path: "/prefetched-poster.jpg",
          overview: "Prefetched synopsis",
          images: {
            logos: [{ iso_639_1: "en", file_path: "/prefetched-logo.png" }],
          },
        },
      });
    });
    await page.route("**/movie/414906/images?**", (route) => {
      logos++;
      return route.fulfill({ json: { logos: [] } });
    });
    await page.route("**/w300/prefetched-poster.jpg", (route) => {
      samples++;
      return route.fulfill({
        contentType: "image/svg+xml",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path fill="#fa781e" d="M0 0h16v16H0z"/></svg>',
      });
    });
    await page.route("**/w500/prefetched-logo.png", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="150"/>',
      }),
    );
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const card = page.locator('[data-focus="home-movie:414906"]');
    await expect(card).toBeVisible();
    await page.clock.install();
    await card[trigger]();
    await page.clock.runFor(350);
    expect(details).toBe(0);
    await page.clock.runFor(100);
    await expect.poll(() => samples).toBe(1);
    // Let image decoding and canvas sampling finish before navigation.
    await page.waitForFunction(async () => {
      const { prefetchArtworkColor } = await import(
        "/src/components/" + "useArtworkColor.ts"
      );
      return (
        (await prefetchArtworkColor("/prefetched-poster.jpg")) === "28, 24, 22"
      );
    });
    await expect(page.locator(".details-page")).toHaveCount(0);
    await page.clock.resume();
    await card.click();
    await expect(page.locator(".synopsis")).toHaveText("Prefetched synopsis");
    await expect(page.locator(".details-page")).toHaveCSS(
      "background-color",
      "rgb(28, 24, 22)",
    );
    expect(details).toBe(1);
    expect(logos).toBe(0);
    expect(samples).toBe(1);
  });
}

test("leaving both hover and focus cancels the Details timer", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/movie/414906?**", (route) => {
    requests++;
    return route.fulfill({
      json: { id: 414906, title: "The Batman", genres: [] },
    });
  });
  await page.goto("/");
  const card = page.locator('[data-focus="home-movie:414906"]');
  await expect(card).toBeVisible();
  await page.clock.install();
  await card.hover();
  await card.focus();
  await page.clock.runFor(150);
  await page.mouse.move(0, 0);
  await page.locator('[data-focus="home-movie:693134"]').focus();
  await page.clock.runFor(600);
  expect(requests).toBe(0);
});

test("speculative failures stay silent and opening Details retries", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/movie/414906?**", (route) => {
    requests++;
    return requests === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({
          json: {
            id: 414906,
            title: "The Batman",
            genres: [],
            overview: "Recovered details",
          },
        });
  });
  await page.goto("/");
  const card = page.locator('[data-focus="home-movie:414906"]');
  await card.focus();
  await expect.poll(() => requests).toBe(1);
  await expect(page.locator(".recovery-banner, .error-banner")).toHaveCount(0);
  await card.click();
  await expect(page.locator(".synopsis")).toHaveText("Recovered details");
  expect(requests).toBe(2);
});

test("opening during a pending prefetch shares the Details request", async ({
  page,
}) => {
  let requests = 0;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/movie/414906?**", async (route) => {
    requests++;
    await pending;
    await route.fulfill({
      json: {
        id: 414906,
        title: "The Batman",
        genres: [],
        overview: "Shared response",
      },
    });
  });
  try {
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const card = page.locator('[data-focus="home-movie:414906"]');
    await card.focus();
    await expect.poll(() => requests).toBe(1);
    await card.click();
    await expect(page.locator(".details-page")).toHaveCount(1);
    release();
    await expect(page.locator(".synopsis")).toHaveText("Shared response");
    expect(requests).toBe(1);
  } finally {
    release();
  }
});
