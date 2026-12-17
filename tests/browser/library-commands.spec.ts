import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("duplicate Save commands while a transaction commits create one card", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator('[data-focus="details-save"]')).toBeVisible();
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (
      ...args: Parameters<typeof original>
    ) {
      const tx = original.apply(this, args);
      if (args[0] === "saved" && args[1] === "readwrite") {
        Object.defineProperty(tx, "oncomplete", {
          set(handler) {
            tx.addEventListener("complete", (event) => {
              const w = window as any;
              (w.releaseSaves ||= []).push(() => handler.call(tx, event));
            });
          },
        });
      }
      return tx;
    };
    const save = document.querySelector<HTMLButtonElement>(
      '[data-focus="details-save"]',
    )!;
    save.click();
    save.click();
  });
  await expect
    .poll(() => page.evaluate(() => (window as any).releaseSaves?.length || 0))
    .toBeGreaterThan(0);
  await page.evaluate(() =>
    (window as any).releaseSaves.forEach((release: () => void) => release()),
  );
  await page.getByRole("button", { name: "My List", exact: true }).click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(1);
  const stored = await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    return storage.saved();
  });
  expect(stored).toHaveLength(1);
  await page.reload();
  await page.getByRole("button", { name: "My List", exact: true }).click();
  await expect(page.locator(".catalog-grid .media-card")).toHaveCount(1);
});
