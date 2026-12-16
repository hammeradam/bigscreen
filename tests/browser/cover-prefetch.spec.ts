import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const trigger of ["focus", "hover"] as const) {
  test(`${trigger} preloads the Details cover without opening the movie`, async ({
    page,
  }) => {
    await page.route("**/trending/movie/week?**", (route) =>
      route.fulfill({
        json: {
          results: [
            { id: 693134, title: "Dune", genre_ids: [] },
            {
              id: 414906,
              title: "The Batman",
              genre_ids: [],
              poster_path: "/batman-poster.jpg",
              backdrop_path: "/batman-cover.jpg",
            },
          ],
          total_pages: 1,
        },
      }),
    );
    const covers: string[] = [];
    await page.route("**/original/batman-cover.jpg", (route) => {
      covers.push(route.request().url());
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"/>',
      });
    });
    const details: string[] = [];
    page.on("request", (request) => {
      if (/\/movie\/414906\?/.test(request.url())) details.push(request.url());
    });
    await page.goto("/");
    const card = page.locator('[data-focus="home-movie:414906"]');
    await expect(card).toBeVisible();
    expect(covers).toHaveLength(0);
    await card[trigger]();
    await expect.poll(() => covers.length).toBe(1);
    await page.locator('[data-focus="home-movie:693134"]').focus();
    await card.focus();
    await card.hover();
    await expect(page.locator(".details-page")).toHaveCount(0);
    expect(covers).toHaveLength(1);
    expect(details).toHaveLength(0);
  });
}
