import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
]) {
  test(`developer controls persist and restore focus at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.route("**/w300/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path fill="#fa781e" d="M0 0h16v16H0z"/></svg>',
      }),
    );
    await page.goto("/");
    const floating = page.getByRole("button", { name: "Open developer menu" });
    await expect(floating).toHaveCount(0);
    await page.locator('[data-focus="nav-settings"]').click();
    await page
      .getByRole("switch", { name: "Floating developer button" })
      .click();
    await expect(floating).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Bottom (left|right)/ }),
    ).toHaveCount(0);
    const buttonBox = await floating.boundingBox();
    const iconBox = await floating.locator("svg").boundingBox();
    expect(buttonBox).not.toBeNull();
    expect(iconBox).not.toBeNull();
    expect(
      Math.abs(
        buttonBox!.x + buttonBox!.width / 2 - iconBox!.x - iconBox!.width / 2,
      ),
    ).toBeLessThan(1);
    expect(
      Math.abs(
        buttonBox!.y + buttonBox!.height / 2 - iconBox!.y - iconBox!.height / 2,
      ),
    ).toBeLessThan(1);
    expect(buttonBox!.x).toBeGreaterThan(viewport.width * 0.8);
    await page.locator('[data-focus="nav-home"]').click();
    await expect(page.locator(".home-page")).toHaveCSS(
      "background-color",
      "rgb(28, 24, 22)",
    );
    await floating.click();
    const dialog = page.getByRole("dialog", { name: "Developer menu" });
    const tint = dialog.getByRole("switch", { name: "Background tint" });
    await expect(tint).toBeFocused();
    await expect(page.locator(".modal-scrim")).toHaveCount(0);
    const popoverBox = await dialog.boundingBox();
    expect(popoverBox!.width).toBeLessThan(viewport.width * 0.4);
    expect(popoverBox!.y + popoverBox!.height).toBeLessThan(buttonBox!.y);
    expect(
      Math.abs(
        popoverBox!.x + popoverBox!.width - buttonBox!.x - buttonBox!.width,
      ),
    ).toBeLessThan(1);
    await page.keyboard.press("Shift+Tab");
    await expect(
      dialog.getByRole("button", { name: "Close", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(tint).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(tint).toHaveAttribute("aria-checked", "false");
    await expect(page.locator(".home-page")).toHaveCSS(
      "background-color",
      "rgb(8, 14, 20)",
    );
    await dialog.getByRole("switch", { name: "Reduce motion" }).click();
    await expect(page.locator(".app")).toHaveClass(/reduce-motion/);
    await dialog.getByRole("switch", { name: "Larger interface text" }).click();
    await expect(page.locator(".app")).toHaveClass(/large-text/);
    await dialog.getByRole("button", { name: "Show diagnostics" }).click();
    await dialog.getByRole("button", { name: "Refresh diagnostics" }).click();
    await expect(dialog.locator("dl")).toContainText(
      `${viewport.width} × ${viewport.height}`,
    );
    await expect(dialog.locator("dl")).toContainText("Browser");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(":focus")).toHaveCount(1);
    await expect(dialog.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(floating).toBeFocused();
    await page.locator('[data-focus="hero-details"]').click();
    await expect(page.locator(".details-page")).toHaveCSS(
      "background-color",
      "rgb(8, 14, 20)",
    );
    await page.reload();
    await expect(floating).toBeVisible();
    await expect(page.locator(".home-page")).toHaveCSS(
      "background-color",
      "rgb(8, 14, 20)",
    );
    await floating.click();
    await expect(tint).toHaveAttribute("aria-checked", "false");
    await tint.click();
    await expect(tint).toHaveAttribute("aria-checked", "true");
    await expect(page.locator(".home-page")).toHaveCSS(
      "background-color",
      "rgb(28, 24, 22)",
    );
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(floating).toBeFocused();
    await page.locator('[data-focus="nav-settings"]').click();
    await floating.click();
    await floating.click();
    await expect(dialog).toHaveCount(0);
    await floating.click();
    await page.locator(".page-description").click();
    await expect(dialog).toHaveCount(0);
    await page
      .getByRole("switch", { name: "Floating developer button" })
      .click();
    await expect(floating).toHaveCount(0);
    await page.reload();
    await expect(floating).toHaveCount(0);
  });
}

for (const width of [1920, 3840]) {
  test(`extra developer tools work and persist at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: (width * 9) / 16 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            sessionStorage.setItem("copied-diagnostics", value);
          },
        },
      });
    });
    await page.goto("/");
    await page.locator('[data-focus="nav-settings"]').click();
    await page
      .getByRole("switch", { name: "Floating developer button" })
      .click();
    await page.locator('[data-focus="nav-home"]').click();
    const floating = page.getByRole("button", { name: "Open developer menu" });
    const panel = page.getByRole("dialog", { name: "Developer menu" });
    await floating.click();
    await expect(
      panel.getByRole("switch", { name: "Focus targets" }),
    ).toHaveCount(0);
    await panel.getByRole("button", { name: "More controls" }).click();
    await panel.getByRole("switch", { name: "Focus targets" }).click();
    await expect(page.locator('[data-focus="hero-details"]')).toHaveCSS(
      "outline-style",
      "dashed",
    );
    await panel.getByRole("switch", { name: "Layout bounds" }).click();
    await expect(page.locator(".home-page")).toHaveCSS(
      "outline-style",
      "dashed",
    );
    await panel.getByRole("switch", { name: "Page transitions" }).click();
    await expect(
      panel.getByRole("switch", { name: "Page transitions" }),
    ).not.toBeChecked();
    const refreshRequest = page.waitForRequest((request) =>
      request.url().includes("api.themoviedb.org/3/trending/"),
    );
    await panel
      .getByRole("button", { name: "Refresh catalog", exact: true })
      .click();
    await refreshRequest;
    await expect(panel.getByRole("status")).toHaveText("Catalog refreshed.");
    await panel.getByRole("button", { name: "Show diagnostics" }).click();
    await panel.getByRole("button", { name: "Copy diagnostics" }).click();
    await expect(panel.getByRole("status")).toHaveText("Diagnostics copied.");
    const copied = await page.evaluate(() =>
      sessionStorage.getItem("copied-diagnostics"),
    );
    expect(JSON.parse(copied!)).toMatchObject({
      host: "Browser",
      page: "home",
    });
    expect(copied).not.toContain("fixture-token");
    await page.reload();
    await expect(page.locator(".home-page")).toHaveCSS(
      "outline-style",
      "dashed",
    );
    await floating.click();
    await panel.getByRole("button", { name: "More controls" }).click();
    await expect(
      panel.getByRole("switch", { name: "Page transitions" }),
    ).not.toBeChecked();
    await expect(
      panel.getByRole("switch", { name: "Focus targets" }),
    ).toBeChecked();
    await panel.getByRole("button", { name: "Close", exact: true }).click();
    await page.evaluate(() => {
      (window as unknown as { motionMutations: number }).motionMutations = 0;
      new MutationObserver((mutations) => {
        (window as unknown as { motionMutations: number }).motionMutations +=
          mutations.filter(
            (m) => m.attributeName === "data-page-motion",
          ).length;
      }).observe(document.documentElement, { attributes: true, subtree: true });
    });
    await page.locator('[data-focus="hero-details"]').click();
    await expect(page.locator(".details-page")).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { motionMutations: number }).motionMutations,
      ),
    ).toBe(0);
    await floating.click();
    await panel.getByRole("button", { name: "More controls" }).click();
    await panel.getByRole("switch", { name: "Background tint" }).click();
    await panel.getByRole("button", { name: "Reset appearance" }).click();
    await expect(
      panel.getByRole("switch", { name: "Background tint" }),
    ).toBeChecked();
    await expect(
      panel.getByRole("switch", { name: "Page transitions" }),
    ).toBeChecked();
    await expect(
      panel.getByRole("switch", { name: "Layout bounds" }),
    ).not.toBeChecked();
    await expect(
      panel.getByRole("switch", { name: "Focus targets" }),
    ).not.toBeChecked();
    await expect(page.locator(".app")).not.toHaveClass(
      /debug-layout-bounds|debug-focus-targets/,
    );
    await expect(floating).toBeVisible();
    await panel.getByRole("button", { name: "Show diagnostics" }).click();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            throw new Error("Unavailable");
          },
        },
      });
    });
    await panel.getByRole("button", { name: "Copy diagnostics" }).click();
    await expect(panel.getByRole("status")).toHaveText(
      "Clipboard unavailable. Diagnostics are shown below.",
    );
    await page.route("https://api.themoviedb.org/3/**", (route) =>
      route.abort(),
    );
    await panel
      .getByRole("button", { name: "Refresh catalog", exact: true })
      .click();
    await expect(panel.getByRole("status")).toHaveText(
      "Catalog refresh failed. Check your connection and try again.",
    );
  });
}
