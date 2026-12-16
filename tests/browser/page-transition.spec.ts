import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const size of [
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
]) {
  for (const largeText of [false, true]) {
    test(`CSS page motion restores focus and exact scroll at ${size.height}p, large text ${largeText}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.addInitScript(() => {
        document.startViewTransition = () => {
          throw Error("Native transitions must not be used");
        };
      });
      await page.goto("/");
      await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
      if (largeText) {
        await page
          .getByRole("button", { name: "Settings", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Larger interface text" })
          .click();
        await page.getByRole("button", { name: "Home", exact: true }).click();
      }
      const header = await page.locator(".topbar").boundingBox();
      const shelf = page.locator(".shelf-track").first();
      const card = shelf.locator(".media-card").last();
      await card.focus();
      await shelf.evaluate((el) => (el.scrollLeft -= 40));
      const id = await card.getAttribute("data-focus");
      const left = await shelf.evaluate((el) => el.scrollLeft);
      const top = await page
        .locator(".home-page")
        .evaluate((el) => el.scrollTop);
      await page.keyboard.press("Enter");
      await expect(page.locator(".details-page")).toHaveCount(1);
      await expect(page.locator(".home-page")).toHaveCount(0);
      expect(await page.locator(".topbar").boundingBox()).toEqual(header);
      await page.keyboard.press("Escape");
      await expect(page.locator(`[data-focus="${id}"]`)).toBeFocused();
      await expect
        .poll(() => shelf.evaluate((el) => el.scrollLeft))
        .toBeCloseTo(left, 0);
      expect(
        await page.locator(".home-page").evaluate((el) => el.scrollTop),
      ).toBeCloseTo(top, 0);
      expect(await page.locator(".topbar").boundingBox()).toEqual(header);
      await expect(
        page.locator(
          ".page-motion-overlay, [data-page-motion], .page-motion-hidden",
        ),
      ).toHaveCount(0);
    });
  }
}

for (const mode of ["os", "app", "unsupported", "throws"] as const) {
  test(`${mode} keeps CSS navigation and focus reliable`, async ({ page }) => {
    if (mode === "os") await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((mode) => {
      Object.defineProperty(document, "startViewTransition", {
        value:
          mode === "unsupported"
            ? undefined
            : () => {
                throw Error("Native transitions must not be used");
              },
      });
      // Record the actual CSS animation, even if it finishes before focus settles.
      (window as unknown as { motion: string[] }).motion = [];
      document.addEventListener("animationstart", (event) => {
        (window as unknown as { motion: string[] }).motion.push(
          (event as AnimationEvent).animationName,
        );
      });
    }, mode);
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    if (mode === "app") {
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("button", { name: "Reduce motion" }).click();
      await page.getByRole("button", { name: "Home", exact: true }).click();
    }
    await page.locator('[data-focus="hero-details"]').click();
    await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
    const motion = await page.evaluate(
      () => (window as unknown as { motion: string[] }).motion,
    );
    if (mode === "os" || mode === "app")
      expect(motion.includes("page-motion-fade-in")).toBe(false);
    else
      await expect
        .poll(() =>
          page.evaluate(() =>
            (window as unknown as { motion: string[] }).motion.includes(
              "page-motion-fade-in",
            ),
          ),
        )
        .toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await expect(
      page.locator(
        ".page-motion-overlay, [data-page-motion], .page-motion-hidden",
      ),
    ).toHaveCount(0);
  });
}

test("same-task open and Back never resurrects Details or leaves decorative layers", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => {
      document
        .querySelector<HTMLElement>('[data-focus="hero-details"]')!
        .click();
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  }
  await expect(page.locator(".details-page")).toHaveCount(0);
  await expect(
    page.locator(
      ".page-motion-overlay, [data-page-motion], .page-motion-hidden",
    ),
  ).toHaveCount(0);
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.locator(
      ".page-motion-overlay, [data-page-motion], .page-motion-hidden",
    ),
  ).toHaveCount(0);
});
