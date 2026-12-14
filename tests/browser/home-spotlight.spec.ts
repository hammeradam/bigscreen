import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { catalog } from "../fixtures/catalog";

for (const scale of [1, 2]) {
  test(`Home keeps the resume caption and progress visible at ${scale}×`, async ({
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
    await expect(card).toBeInViewport({ ratio: 1 });
    await expect(card.locator(".card-meta")).toHaveText("90 min left");
    const title = await card.locator(".card-title").boundingBox();
    const meta = await card.locator(".card-meta").boundingBox();
    const track = await card.locator(".card-progress").boundingBox();
    const fill = await card.locator(".card-progress i").boundingBox();
    expect(title!.y + title!.height).toBeLessThan(meta!.y);
    expect(meta!.y + meta!.height).toBeLessThan(track!.y);
    expect(fill!.width / track!.width).toBeCloseTo(0.25);
    await page.keyboard.press("ArrowDown");
    await expect(card).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(explore).toBeFocused();
  });
}

test("a failed backdrop falls back to a contained poster without hiding the shelf", async ({
  page,
}) => {
  await page.route("https://image.tmdb.org/**", (route) =>
    route.request().url().includes("/w1280/")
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
  await expect(page.locator(".shelf .card-art").first()).toBeInViewport({
    ratio: 0.6,
  });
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
