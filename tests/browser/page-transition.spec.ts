import { expect } from "@playwright/test";
import { test } from "./fixtures";

// Observe the real native transition instead of replacing its capture/animation.
async function observeTransitions(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document);
    const state = window as unknown as {
      transitions: ViewTransition[];
      transitionReady: Promise<void>;
    };
    state.transitions = [];
    document.startViewTransition = ((update: () => void) => {
      const transition = start(update);
      state.transitions.push(transition);
      state.transitionReady = transition.ready;
      return transition;
    }) as typeof document.startViewTransition;
  });
}

for (const size of [
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
]) {
  for (const largeText of [false, true]) {
    test(`Home and Details crossfade restores focus and exact scroll at ${size.height}p, large text ${largeText}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await observeTransitions(page);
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
      const capture = `artifacts/crossfade/${size.height}p-${largeText ? "large" : "normal"}`;
      await page.screenshot({ path: `${capture}-home.png` });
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
      await page.evaluate(async () => {
        await (window as unknown as { transitionReady: Promise<void> })
          .transitionReady;
      });
      const animations = await page.evaluate(() =>
        document.getAnimations().map((animation) => ({
          duration: animation.effect?.getTiming().duration,
          frames: (animation.effect as KeyframeEffect).getKeyframes(),
        })),
      );
      expect(animations.some((animation) => animation.duration === 180)).toBe(
        true,
      );
      await page.evaluate(() => {
        document.getAnimations().forEach((animation) => {
          animation.pause();
          animation.currentTime = 90;
        });
      });
      await page.screenshot({ path: `${capture}-midpoint.png` });
      expect(
        animations.some((animation) =>
          animation.frames.some((frame) => "transform" in frame),
        ),
      ).toBe(false);
      expect(await page.locator(".topbar").boundingBox()).toEqual(header);
      // Back works while the outgoing bitmap is still fading; only Details
      // controls are live and existing route focus owns the final selection.
      await page.keyboard.press("Escape");
      await expect(page.locator(`[data-focus="${id}"]`)).toBeFocused();
      await expect(page.locator(".details-page")).toHaveCount(0);
      expect(await shelf.evaluate((el) => el.scrollLeft)).toBeCloseTo(left, 0);
      expect(
        await page.locator(".home-page").evaluate((el) => el.scrollTop),
      ).toBeCloseTo(top, 0);
      expect(await page.locator(".topbar").boundingBox()).toEqual(header);
      await page.evaluate(async () => {
        await Promise.all(
          (
            window as unknown as { transitions: ViewTransition[] }
          ).transitions.map((transition) =>
            transition.finished.catch(() => {}),
          ),
        );
      });
      await page.screenshot({ path: `${capture}-restored.png` });
      expect(
        await page.evaluate(
          () =>
            (window as unknown as { transitions: unknown[] }).transitions
              .length,
        ),
      ).toBe(2);
    });
  }
}

for (const mode of ["os", "app", "unsupported", "throws"] as const) {
  test(`${mode} bypass keeps Home/Details navigation and focus reliable`, async ({
    page,
  }) => {
    if (mode === "os") await page.emulateMedia({ reducedMotion: "reduce" });
    await observeTransitions(page);
    if (mode === "unsupported")
      await page.addInitScript(() => {
        Object.defineProperty(document, "startViewTransition", {
          value: undefined,
        });
      });
    if (mode === "throws")
      await page.addInitScript(() => {
        document.startViewTransition = () => {
          throw Error("Capture unavailable");
        };
      });
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    if (mode === "app") {
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("button", { name: "Reduce motion" }).click();
      await page.getByRole("button", { name: "Home", exact: true }).click();
    }
    await page.locator('[data-focus="hero-details"]').click();
    await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
    await expect(
      page.locator(".vt-shared-backdrop, .vt-shared-title"),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await expect(
      page.locator(".vt-shared-backdrop, .vt-shared-title"),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { transitions: unknown[] }).transitions.length,
      ),
    ).toBe(0);
  });
}

test("same-task open and Back drains a pending capture without resurrecting Details", async ({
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
  await page.waitForTimeout(300);
  await expect(page.locator(".details-page")).toHaveCount(0);
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator('[data-focus="details-play"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.locator(".vt-shared-backdrop, .vt-shared-title"),
  ).toHaveCount(0);
});
