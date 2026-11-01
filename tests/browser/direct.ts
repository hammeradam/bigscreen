import type { Page } from "@playwright/test";

/** Mark the page as the Direct host before the app boots. */
export async function asDirectHost(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const meta = document.createElement("meta");
      meta.name = "cinesphere-direct";
      document.head.append(meta);
    });
  });
}
