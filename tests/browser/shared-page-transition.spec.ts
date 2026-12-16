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
