import { expect } from "@playwright/test";
import { test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.route("https://www.cinezo.st/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<button>Provider Play</button>",
    }),
  );
});

test("cursor controls explicitly launch the native companion with only the provider URL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).tizen = {
      ApplicationControl: class {
        constructor(
          public operation: string,
          public uri: string,
          public mime: unknown,
          public category: unknown,
          public data: unknown,
          public mode: string,
        ) {}
      },
      application: {
        launchAppControl(control: unknown, id: string, success: () => void) {
          (window as any).cursorLaunch = { control, id };
          success();
        },
      },
    };
  });
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByRole("button", { name: "Cursor controls", exact: true })
    .click();
  expect(await page.evaluate(() => (window as any).cursorLaunch)).toEqual({
    id: "org.cinesphere.cursor",
    control: {
      operation: "http://tizen.org/appcontrol/operation/view",
      uri: "https://www.cinezo.st/watch/movie/693134",
      mime: null,
      category: null,
      data: null,
      mode: "GROUP",
    },
  });
});

test("unavailable native cursor leaves web playback and Back usable", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByRole("button", { name: "Cursor controls", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Tizen 9");
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
});

test("missing companion reports launch failure without closing the player", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).tizen = {
      ApplicationControl: class {},
      application: {
        launchAppControl(
          _control: unknown,
          _id: string,
          _success: () => void,
          error: () => void,
        ) {
          error();
        },
      },
    };
  });
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByRole("button", { name: "Cursor controls", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Install the companion");
  await expect(page.locator("iframe")).toHaveCount(1);
});
