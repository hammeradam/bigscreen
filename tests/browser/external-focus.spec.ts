import { expect } from "@playwright/test";
import { test } from "./fixtures";
for (const provider of ["cinezo", "vidsrc"] as const) {
  test(`${provider} keeps focus in the app and Back exits watch mode then playback`, async ({
    page,
  }) => {
    await page.route(
      provider === "cinezo"
        ? "https://www.cinezo.st/**"
        : "https://vidsrc.buzz/**",
      (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<button autofocus>Provider control</button>",
        }),
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`[data-focus="settings-provider-${provider}"]`).click();
    await expect(
      page.locator(`[data-focus="settings-provider-${provider}"]`),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    const watch = page.getByRole("button", {
      name: "Watch fullscreen",
      exact: true,
    });
    const frame = page.locator("iframe");
    await expect(watch).toBeFocused();
    await expect(frame).toHaveAttribute("tabindex", "-1");
    if (provider === "vidsrc")
      await expect(frame).toHaveAttribute("src", /autoplay=true/);
    await frame.evaluate((el: HTMLIFrameElement) => el.focus());
    await expect(watch).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(frame).not.toBeFocused();
    await watch.focus();
    await page.keyboard.press("Tab");
    await expect(frame).not.toBeFocused();
    await watch.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Show player controls" }),
    ).toBeFocused();
    await expect(frame).not.toBeFocused();
    await page.keyboard.press("Escape");
    await expect(watch).toBeFocused();
    await expect(frame).toHaveCount(1);
    await watch.click();
    await page.keyboard.press("Enter");
    await expect(watch).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
    await expect(frame).toHaveCount(0);
  });
}
