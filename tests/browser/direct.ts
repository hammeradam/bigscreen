import type { Page } from "@playwright/test";

export async function asDirectHost(page: Page) {
  await page.addInitScript(() => {
    const install = () => {
      if (!document.head) return false;
      if (!document.querySelector('meta[name="cinesphere-direct"]')) {
        const meta = document.createElement("meta");
        meta.name = "cinesphere-direct";
        document.head.append(meta);
      }
      return true;
    };
    if (!install()) {
      const observer = new MutationObserver(() => {
        if (install()) observer.disconnect();
      });
      observer.observe(document, { childList: true, subtree: true });
    }
  });
}
