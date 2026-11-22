import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("leaving Settings cancels pending replacement credentials", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = false;
  await page.route(
    "https://api.themoviedb.org/3/authentication",
    async (route) => {
      requested = true;
      await pending;
      await route.fulfill({ json: { success: true } }).catch(() => {});
    },
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("TMDB Read Access Token").fill("replacement-token");
  await page.getByRole("button", { name: "Save connection" }).click();
  await expect.poll(() => requested).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  release();
  // Allow the late request and its state callbacks to finish before reloading.
  await page.waitForTimeout(150);
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByLabel("TMDB Read Access Token")).toHaveValue(
    "fixture-token",
  );
});

test("background Home completion does not steal browse focus", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "https://api.themoviedb.org/3/tv/popular**",
    async (route) => {
      await pending;
      await route.fulfill({ json: { results: [] } });
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Movies", exact: true }).click();
  const choice = page.getByRole("button", {
    name: "Science Fiction",
    exact: true,
  });
  await choice.click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(7);
  await page.clock.install();
  const response = page.waitForResponse((res) =>
    res.url().includes("/tv/popular"),
  );
  release();
  await (await response).finished();
  await page.clock.runFor(150);
  await expect(choice).toBeFocused();
});

test("replacing a search cancels its request and ignores its late failure", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  await page.route("https://api.themoviedb.org/3/search/**", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("query");
    if (query === "old") {
      started = true;
      await pending;
      await route.fulfill({ status: 500, json: {} }).catch(() => {});
    } else
      await route.fulfill({
        json: {
          results: route.request().url().includes("/search/movie")
            ? [{ id: 42, title: "Latest title" }]
            : [],
        },
      });
  });
  try {
    await page.goto("/");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const input = page.getByRole("textbox", {
      name: "Search movies and TV shows",
    });
    await input.fill("old");
    await expect.poll(() => started).toBe(true);
    const cancelled = page.waitForEvent(
      "requestfailed",
      (request) => new URL(request.url()).searchParams.get("query") === "old",
    );
    await input.fill("new");
    await cancelled;
    await expect(
      page.getByRole("button", { name: "Details for Latest title" }),
    ).toBeVisible();
    release();
    await expect(page.locator(".recovery-banner")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Details for Latest title" }),
    ).toBeVisible();
  } finally {
    release();
  }
});

test("fresh persisted catalog hydrates before reload requests and contains no credentials", async ({
  page,
}) => {
  let homeRequests = 0;
  page.on("request", (request) => {
    if (
      request.url().includes("/trending/movie/week") ||
      request.url().includes("/tv/popular")
    )
      homeRequests++;
  });
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { storage } = await import("/src/lib/" + "storage.ts");
        const cached = await storage.cache("catalog-query-client");
        return Boolean(
          cached?.value?.clientState?.queries?.some(
            (q: { queryKey: unknown[] }) => q.queryKey[3] === "home",
          ),
        );
      }),
    )
    .toBe(true);
  expect(homeRequests).toBe(2);
  const serialized = await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    return JSON.stringify(await storage.cache("catalog-query-client"));
  });
  expect(serialized).not.toContain("fixture-token");
  expect(serialized).not.toContain('"library"');
  await page.reload();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  expect(homeRequests).toBe(2);
});
