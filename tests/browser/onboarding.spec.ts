import { expect, test } from "@playwright/test";

test("first run guides connection, rejects invalid tokens, and persists a valid one", async ({
  page,
}) => {
  let credential = "";
  await page.route("https://api.themoviedb.org/3/**", (route) => {
    const url = route.request().url();
    if (url.endsWith("/authentication")) {
      credential = route.request().headers().authorization;
      return route.fulfill({
        status: credential === "Bearer valid-token" ? 200 : 401,
        json: { success: credential === "Bearer valid-token" },
      });
    }
    return route.fulfill({
      json: {
        results: [
          {
            id: 1,
            title: "Live movie",
            name: "Live series",
            release_date: "2026-01-01",
          },
        ],
        total_pages: 1,
        genres: [],
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your cinema starts here" }),
  ).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Get started" }).click();
  const token = page.getByLabel("TMDB Read Access Token", { exact: true });
  await expect(token).toBeFocused();
  await page.getByRole("button", { name: "Connect & start browsing" }).click();
  await expect(page.getByRole("alert")).toContainText("Enter");
  await token.fill("bad-token");
  await page.getByRole("button", { name: "Connect & start browsing" }).click();
  await expect(page.getByRole("alert")).toContainText("not accepted");
  await expect(token).toHaveValue("bad-token");
  await token.fill("valid-token");
  await page.getByRole("button", { name: "Connect & start browsing" }).click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(page.getByRole("heading", { name: "Live movie" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Live movie" })).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your cinema starts here" }),
  ).toBeVisible();
});

for (const scale of [1, 2]) {
  test(`setup supports Back and fits at ${scale}×`, async ({ page }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await page.goto("/");
    await expect(page.locator('[data-focus="onboarding-start"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByLabel("TMDB Read Access Token", { exact: true }),
    ).toBeFocused();
    const box = await page
      .getByRole("button", { name: "Connect & start browsing" })
      .boundingBox();
    expect(box!.y + box!.height).toBeLessThan(1080 * scale);
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-focus="onboarding-start"]')).toBeFocused();
  });
}

test("network failures retain the token for retry and Back cancels pending validation", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  let started = false;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let fail = true;
  await page.route(
    "https://api.themoviedb.org/3/authentication",
    async (route) => {
      if (fail) return route.abort();
      started = true;
      await pending;
      await route.fulfill({ json: { success: true } }).catch(() => {});
    },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Get started" }).click();
  const field = page.getByLabel("TMDB Read Access Token", { exact: true });
  await field.fill("retained-token");
  await page.getByRole("button", { name: "Show token", exact: true }).click();
  await expect(field).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Connect & start browsing" }).click();
  await expect(page.getByRole("alert")).toContainText("internet connection");
  await expect(field).toHaveValue("retained-token");
  fail = false;
  await page.getByRole("button", { name: "Connect & start browsing" }).click();
  await expect.poll(() => started).toBe(true);
  await page.keyboard.press("Escape");
  release!();
  await expect(
    page.getByRole("heading", { name: "Your cinema starts here" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your cinema starts here" }),
  ).toBeVisible();
});
