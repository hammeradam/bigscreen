import { test, expect } from "@playwright/test";

test("sleep retains the phone bearer and wake reconnects without pairing", async ({
  page,
}) => {
  let sleeping = true;
  let first = true;
  const state = {
    protocolVersion: 8,
    hostRevision: 1,
    mode: "app",
    pairing: null,
    pending: null,
    paired: true,
  };
  await page.addInitScript(() =>
    localStorage.setItem("cinesphere-session", "remembered"),
  );
  await page.route("**/api/events", async (route) => {
    if (first) {
      first = false;
      await route.fulfill({
        contentType: "text/event-stream",
        body: `event: state\ndata: ${JSON.stringify(state)}\n\nevent: sleeping\ndata: {}\n\n`,
      });
    } else await route.fulfill({ status: 503, json: { error: "sleeping" } });
  });
  await page.route("**/api/state", (route) =>
    sleeping
      ? route.fulfill({ status: 503, json: { error: "sleeping" } })
      : route.fulfill({ json: state }),
  );
  await page.goto("/");
  await expect(page.locator("#connection")).toContainText("Disconnected");
  expect(
    await page.evaluate(() => localStorage.getItem("cinesphere-session")),
  ).toBe("remembered");
  sleeping = false;
  await expect(page.locator("#connection")).toHaveText("Connected to your TV");
  expect(
    await page.evaluate(() => localStorage.getItem("cinesphere-session")),
  ).toBe("remembered");
});
