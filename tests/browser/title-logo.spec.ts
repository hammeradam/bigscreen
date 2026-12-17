import { expect } from "@playwright/test";
import { test } from "./fixtures";

const logo = {
  contentType: "image/svg+xml",
  body: '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="150"><rect width="100%" height="100%" fill="white"/></svg>',
};

const imagesRoute = (path: string) => ({
  json: { logos: [{ iso_639_1: "en", file_path: path }] },
});

test("focusing a card prefetches its title logo before the details screen opens", async ({
  page,
}) => {
  const lookups: string[] = [];
  await page.route("**/movie/414906/images?**", (route) => {
    lookups.push(route.request().url());
    return route.fulfill(imagesRoute("/batman-logo.png"));
  });
  await page.route("**/movie/414906?**", (route) =>
    route.fulfill({
      json: {
        id: 414906,
        title: "The Batman",
        genres: [],
        images: { logos: [{ iso_639_1: "en", file_path: "/batman-logo.png" }] },
      },
    }),
  );
  const artwork = page.waitForRequest("**/w500/batman-logo.png");
  await page.goto("/");
  const card = page.locator('[data-focus="home-movie:414906"]');
  await card.focus();
  await artwork;
  expect(lookups).toHaveLength(0);
  await expect(card).toBeFocused();
});

test("the title box keeps its size while the logo replaces the text", async ({
  page,
}) => {
  let releaseLogo!: () => void;
  const logoReady = new Promise<void>((resolve) => (releaseLogo = resolve));
  await page.route("**/movie/414906/images?**", (route) =>
    route.fulfill(imagesRoute("/batman-logo.png")),
  );
  await page.route("**/w500/batman-logo.png", async (route) => {
    await logoReady;
    await route.fulfill(logo);
  });
  await page.goto("/");
  await page.locator('[data-focus="home-movie:414906"]').click();

  const facts = page.locator(".detail-facts");
  const heading = page.locator(".detail-hero h1");
  const text = heading.locator(".spotlight-title-text");
  const artwork = heading.locator(".spotlight-logo");
  await expect(facts).toBeVisible();
  await expect(text).toBeVisible();
  await expect(artwork).toBeHidden();
  const before = (await facts.boundingBox())!;

  releaseLogo();
  await expect(artwork).toBeVisible();
  await expect(text).toBeHidden();
  const after = (await facts.boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(1);
});
