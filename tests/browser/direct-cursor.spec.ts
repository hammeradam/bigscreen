import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const provider of ["cinezo", "vidsrc"] as const) {
  test(`Direct Play opens ${provider} cursor mode automatically without other viewing modes`, async ({
    page,
  }) => {
    await page.addInitScript(() =>
      document.addEventListener("DOMContentLoaded", () => {
        const meta = document.createElement("meta");
        meta.name = "cinesphere-direct";
        document.head.append(meta);
      }),
    );
    const launches: string[] = [];
    await page.route("**/tv/provider", async (route) => {
      launches.push(route.request().postDataJSON().url);
      await route.fulfill({ json: { accepted: true } });
    });
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/commands", (route) =>
      route.fulfill({ json: { commands: [], paired: false } }),
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`[data-focus="settings-provider-${provider}"]`).click();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    await expect.poll(() => launches.length).toBe(1);
    expect(launches[0]).toBe(
      provider === "vidsrc"
        ? "https://vidsrc.buzz/embed/movie/693134?autoplay=true"
        : "https://www.cinezo.st/watch/movie/693134",
    );
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: /Watch fullscreen|Use native player|Cursor controls/,
      }),
    ).toHaveCount(0);
  });
}

test("Back cancels a provider launch that has not opened yet", async ({
  page,
}) => {
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const meta = document.createElement("meta");
      meta.name = "cinesphere-direct";
      document.head.append(meta);
    }),
  );
  let releaseLaunch: (() => void) | undefined;
  const launchGate = new Promise<void>((resolve) => {
    releaseLaunch = resolve;
  });
  let started: (() => void) | undefined;
  const launchStarted = new Promise<void>((resolve) => {
    started = resolve;
  });
  const launches: Array<{ launchId: string }> = [];
  const cancellations: string[] = [];
  const host = {
    protocolVersion: 2,
    hostRevision: 4,
    pairing: null,
    pending: null,
    paired: false,
    mode: "app",
  };
  await page.route("**/tv/status", (route) => route.fulfill({ json: host }));
  await page.route("**/tv/commands", (route) =>
    route.fulfill({
      json: { commands: [], paired: false, hostRevision: host.hostRevision },
    }),
  );
  await page.route("**/tv/provider", async (route) => {
    launches.push(route.request().postDataJSON());
    started?.();
    await launchGate;
    try {
      await route.fulfill({ json: { accepted: true } });
    } catch {
      /* The page aborted the launch before the host accepted it. */
    }
  });
  await page.route("**/tv/provider/cancel", (route) => {
    cancellations.push(route.request().postDataJSON().launchId);
    releaseLaunch?.();
    return route.fulfill({ json: { cancelled: true } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-vidsrc"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await launchStarted;
  await page
    .getByRole("button", { name: "Back to details", exact: true })
    .click();
  await expect.poll(() => cancellations.length).toBe(1);
  expect(cancellations[0]).toBe(launches[0].launchId);
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
});

test("Direct cursor launch failure offers retry and Back without starting a preview", async ({
  page,
}) => {
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const meta = document.createElement("meta");
      meta.name = "cinesphere-direct";
      document.head.append(meta);
    }),
  );
  let attempts = 0;
  await page.route("**/tv/provider", (route) => {
    attempts++;
    return route.fulfill({
      status: attempts === 1 ? 503 : 200,
      json: { accepted: true },
    });
  });
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await page.clock.install();
  await page.locator('[data-focus="details-play"]').click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.clock.runFor(100);
  await expect(
    page.getByRole("button", { name: "Try again", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => attempts).toBe(2);
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
});
