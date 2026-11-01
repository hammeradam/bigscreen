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
