import { test, expect } from "@playwright/test";

for (const input of ["host", "keyboard", "mouse"] as const) {
  test(`render failure remains recoverable with ${input} input`, async ({
    page,
  }) => {
    await page.route(/\/src\/App\.tsx(?:\?.*)?$/, (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: 'export default function App() { throw new Error("boot failed"); }',
      }),
    );
    let documentLoads = 0;
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame())
        documentLoads++;
    });
    await page.goto("/");
    const reload = page.getByRole("button", { name: "Reload app" });
    await expect(reload).toBeFocused();
    if (input === "host") {
      await page.evaluate(() =>
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            keyCode: 13,
            bubbles: true,
            cancelable: true,
          }),
        ),
      );
    } else if (input === "keyboard") {
      await page.keyboard.press("Enter");
    } else {
      await reload.click();
    }
    await expect.poll(() => documentLoads).toBe(2);
    await expect(reload).toBeFocused();
  });
}

test("damaged stored preferences boot safely without deleting a saved title", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="onboarding-start"]')).toBeVisible();
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.save({
      id: 42,
      type: "movie",
      title: "Keep me",
      overview: "",
      year: "2026",
      poster: null,
      backdrop: null,
      genres: [],
    });
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("cinesphere", 1);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve) => {
      const tx = db.transaction("settings", "readwrite");
      tx.objectStore("settings").put(
        { token: null, largeText: true },
        "preferences",
      );
      tx.oncomplete = () => resolve();
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator('[data-focus="onboarding-start"]')).toBeFocused();
  await expect(page.locator('[data-focus="recovery-reload"]')).toHaveCount(0);
  const saved = await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    return storage.saved();
  });
  expect(saved.map((media: { title: string }) => media.title)).toEqual([
    "Keep me",
  ]);
});
