import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

const movie = (id: number, title: string) => ({
  id,
  title,
  release_date: "2024-01-01",
  genre_ids: [18],
});

async function measure(page: Page) {
  return page.evaluate(async () => {
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>(".catalog-grid .media-card"),
    );
    const samples: number[] = [];
    cards[0]?.focus();
    for (let i = 0; i < 30; i++) {
      const start = performance.now();
      const event = new KeyboardEvent("keydown", { bubbles: true });
      Object.defineProperty(event, "keyCode", {
        get: () => (i % 2 ? 37 : 39),
      });
      document.dispatchEvent(event);
      samples.push(performance.now() - start);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    samples.sort((a, b) => a - b);
    const at = (fraction: number) =>
      samples[
        Math.min(samples.length - 1, Math.ceil(samples.length * fraction) - 1)
      ];
    return { cards: cards.length, p50: at(0.5), p95: at(0.95) };
  });
}

async function loadPages(page: Page, target: number) {
  const cards = page.locator(".catalog-grid .media-card");
  while ((await cards.count()) < target * 20) {
    const before = await cards.count();
    await page.locator('[data-focus="browse-more"]').click();
    await expect.poll(() => cards.count()).toBeGreaterThan(before);
  }
}

for (const scale of [1, 2]) {
  test(`records catalog limits at ${scale}×`, async ({ page }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.route(
      "https://api.themoviedb.org/3/discover/movie**",
      async (route) => {
        const number = Number(
          new URL(route.request().url()).searchParams.get("page"),
        );
        await route.fulfill({
          json: {
            results: Array.from({ length: 20 }, (_, i) =>
              movie(number * 100 + i, `Title ${number}-${i}`),
            ),
            total_pages: 60,
          },
        });
      },
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Movies", exact: true }).click();
    // Do not mistake the pending initial page for a request to load page two.
    await expect(page.locator(".catalog-grid .media-card")).toHaveCount(20);
    const results: Record<string, Awaited<ReturnType<typeof measure>>> = {};
    for (const pages of [1, 10, 50]) {
      await loadPages(page, pages);
      results[pages] = await measure(page);
      expect(results[pages].cards).toBe(pages * 20);
      expect(results[pages].p95).toBeGreaterThan(0);
    }
    mkdirSync("artifacts", { recursive: true });
    writeFileSync(
      `artifacts/catalog-limits-${scale}x.json`,
      JSON.stringify(results, null, 2),
    );
    console.log(`catalog limits at ${scale}×`, results);
  });
}
