import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-native"]').click();
  await expect(
    page.locator('[data-focus="settings-provider-native"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Home", exact: true }).click();
});

test("Back while saving a source does not launch playback after the write finishes", async ({
  page,
}) => {
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("https://media.test/delayed.mp4");
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (
      ...args: Parameters<typeof original>
    ) {
      const tx = original.apply(this, args);
      if (args[0] === "sources" && args[1] === "readwrite") {
        Object.defineProperty(tx, "oncomplete", {
          set(handler) {
            tx.addEventListener("complete", (event) => {
              (window as any).finishSourceSave = () => {
                handler.call(tx, event);
                (window as any).sourceSaved = true;
              };
            });
          },
        });
      }
      return tx;
    };
  });
  await page.locator('[data-focus="source-play"]').click();
  await expect(page.locator('[data-focus="source-play"]')).toBeDisabled();
  await expect
    .poll(() => page.evaluate(() => typeof (window as any).finishSourceSave))
    .toBe("function");
  await page.keyboard.press("Escape");
  await page.evaluate(() => (window as any).finishSourceSave());
  await expect
    .poll(() => page.evaluate(() => (window as any).sourceSaved))
    .toBe(true);
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
});

test("hiding an ended episode cancels automatic next playback", async ({
  page,
}) => {
  const videoBytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/*.mp4", (route) =>
    route.fulfill({
      contentType: "video/mp4",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: videoBytes,
    }),
  );
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSource({
      key: "tv:100088:1:1",
      url: "https://media.test/first.mp4",
    });
    await storage.setSource({
      key: "tv:100088:1:2",
      url: "https://media.test/next.mp4",
    });
  });
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
  await page.locator('[data-focus="episode-1"]').click();
  await expect(page.locator("video")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video: HTMLVideoElement) => video.readyState),
    )
    .toBeGreaterThan(1);
  await page
    .locator("video")
    .evaluate((video: HTMLVideoElement) => video.pause());
  await page.clock.install();
  await expect
    .poll(async () => {
      await page.locator("video").dispatchEvent("ended");
      return page.locator('[data-focus="player-next"]').count();
    })
    .toBe(1);
  await expect(page.getByText(/Starts in \d+ seconds/)).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.fastForward(20000);
  await expect(page.getByText(/Starts in \d+ seconds/)).toHaveCount(0);
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/first.mp4",
  );
});

for (const action of ["Back", "Settings"] as const) {
  test(`${action} while reading a source does not reopen its dialog`, async ({
    page,
  }) => {
    await page.locator('[data-focus="hero-details"]').click();
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (
        ...args: Parameters<typeof original>
      ) {
        const request = original.apply(this, args);
        if (this.name === "sources") {
          Object.defineProperty(request, "onsuccess", {
            set(handler) {
              request.addEventListener("success", (event) => {
                (window as any).finishSourceRead = () =>
                  handler.call(request, event);
              });
            },
          });
        }
        return request;
      };
    });
    await page.locator('[data-focus="details-play"]').click();
    await expect
      .poll(() => page.evaluate(() => typeof (window as any).finishSourceRead))
      .toBe("function");
    if (action === "Back") await page.keyboard.press("Escape");
    else
      await page.getByRole("button", { name: "Settings", exact: true }).click();
    const destination = page.locator(
      action === "Back"
        ? '[data-focus="hero-details"]'
        : '[data-focus="settings-token"]',
    );
    await expect(destination).toBeVisible();
    await page.evaluate(() => (window as any).finishSourceRead());
    await expect(
      page.getByRole("dialog", { name: "Playback source" }),
    ).toHaveCount(0);
    await expect(destination).toBeVisible();
  });
}

test("Back during setup persistence does not launch its player", async ({
  page,
}) => {
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      playbackSetupComplete: false,
    });
  });
  await page.reload();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page.locator('[data-focus="setup-next"]').click();
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (
      ...args: Parameters<typeof original>
    ) {
      const tx = original.apply(this, args);
      if (args[0] === "settings" && args[1] === "readwrite") {
        Object.defineProperty(tx, "oncomplete", {
          set(handler) {
            tx.addEventListener("complete", (event) => {
              (window as any).finishSetupSave = () => handler.call(tx, event);
            });
          },
        });
      }
      return tx;
    };
  });
  await page.locator('[data-focus="setup-open"]').click();
  await expect
    .poll(() => page.evaluate(() => typeof (window as any).finishSetupSave))
    .toBe("function");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Set up playback" }),
  ).toHaveCount(0);
  await page.evaluate(() => (window as any).finishSetupSave());
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Playback source" }),
  ).toHaveCount(0);
  await expect(page.locator("video, iframe")).toHaveCount(0);
});
