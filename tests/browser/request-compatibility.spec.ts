import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
import { catalog } from "../fixtures/catalog";

test("imports observed provider progress without static AbortSignal.timeout", async ({
  page,
}) => {
  await asDirectHost(page);
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, "timeout", {
      value: undefined,
      configurable: true,
    });
  });
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.route("**/tv/provider-progress", (route) =>
    route.fulfill({
      json: [
        {
          key: "movie:693134",
          seconds: 125,
          duration: 7200,
          updatedAt: 2,
          watched: false,
        },
      ],
    }),
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeVisible();
  await page.evaluate(async (media) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setProgress({
      key: "movie:693134",
      media,
      provider: "vidsrc",
      seconds: 0,
      duration: 0,
      updatedAt: 1,
      positionKnown: false,
      watched: false,
    });
  }, catalog[0]);
  await page.reload();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { storage } = await import("/src/lib/" + "storage.ts");
        return (await storage.progress()).find(
          (entry: { key: string }) => entry.key === "movie:693134",
        )?.seconds;
      }),
    )
    .toBe(125);
  await page.locator('[data-focus="continue-movie:693134"]').click();
  await expect(
    page.getByRole("dialog", { name: "Continue watching", exact: true }),
  ).toContainText("2:05");
});
