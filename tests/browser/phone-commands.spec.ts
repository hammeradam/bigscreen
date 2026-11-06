import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost as directHost } from "./direct";

type KeyCommand = { id: number; type: "key"; key: string };
type PhoneMocks = { batches: KeyCommand[][] };
const status = {
  protocolVersion: 5,
  pairing: null,
  pending: null,
  paired: true,
  phoneName: "Test phone",
  mode: "app",
  hostRevision: 3,
  title: "CineSphere",
};

async function mockPhone(page: Page): Promise<PhoneMocks> {
  const mocks: PhoneMocks = { batches: [] };
  await page.route("**/tv/status", (route) => route.fulfill({ json: status }));
  await page.route("**/tv/commands", (route) => {
    const commands = mocks.batches.shift() ?? [];
    return route.fulfill({
      json: { commands, paired: true, hostRevision: status.hostRevision },
    });
  });
  await page.route("**/tv/state", (route) =>
    route.fulfill({ json: { accepted: true } }),
  );
  return mocks;
}

test("two queued Back commands each commit before the next runs", async ({
  page,
}) => {
  await directHost(page);
  const phone = await mockPhone(page);
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
  phone.batches.push([
    { id: 1, type: "key", key: "Escape" },
    { id: 2, type: "key", key: "Escape" },
  ]);
  await expect(
    page.getByRole("dialog", { name: "Leave CineSphere" }),
  ).toBeVisible();
});

test("two queued Back commands open and then close the exit prompt", async ({
  page,
}) => {
  await directHost(page);
  await page.addInitScript(() => {
    const keys: string[] = [];
    document.addEventListener("keydown", (event) => keys.push(event.key), true);
    (window as unknown as { remoteKeys: string[] }).remoteKeys = keys;
  });
  const phone = await mockPhone(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  phone.batches.push([
    { id: 1, type: "key", key: "Escape" },
    { id: 2, type: "key", key: "Escape" },
  ]);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { remoteKeys: string[] }).remoteKeys.filter(
            (key) => key === "Escape",
          ).length,
      ),
    )
    .toBe(2);
  await expect(
    page.getByRole("dialog", { name: "Leave CineSphere" }),
  ).toHaveCount(0);
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
});

test("Enter followed by Back applies against the committed screen", async ({
  page,
}) => {
  await directHost(page);
  const phone = await mockPhone(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  phone.batches.push([
    { id: 1, type: "key", key: "Enter" },
    { id: 2, type: "key", key: "Escape" },
  ]);
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.getByRole("dialog", { name: "Leave CineSphere" }),
  ).toHaveCount(0);
  await expect(page.locator('[data-focus="details-back"]')).toHaveCount(0);
});

test("a hung status request times out and polling recovers", async ({
  page,
}) => {
  await directHost(page);
  await page.clock.install();
  let calls = 0;
  await page.route("**/tv/status", (route) => {
    calls++;
    return calls === 1
      ? new Promise(() => {})
      : route.fulfill({ json: status });
  });
  await page.route("**/tv/commands", (route) =>
    route.fulfill({
      json: {
        commands: [{ id: 1, type: "key", key: "Escape" }],
        paired: true,
        hostRevision: status.hostRevision,
      },
    }),
  );
  await page.route("**/tv/state", (route) =>
    route.fulfill({ json: { accepted: true } }),
  );
  await page.goto("/");
  await page.clock.runFor(6000);
  await expect(
    page.getByRole("dialog", { name: "Leave CineSphere" }),
  ).toBeVisible();
});

test("a focus-dependent command after Back acts on the destination", async ({
  page,
}) => {
  await directHost(page);
  const phone = await mockPhone(page);
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
  phone.batches.push([
    { id: 1, type: "key", key: "Escape" },
    { id: 2, type: "key", key: "Enter" },
  ]);
  await expect(
    page.getByRole("button", { name: "Explore film", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
});

test("a directional command after Back acts from the restored focus", async ({
  page,
}) => {
  await directHost(page);
  const phone = await mockPhone(page);
  await page.goto("/");
  await page.locator('[data-focus="hero-details"]').click();
  await expect(page.locator('[data-focus="details-back"]')).toBeVisible();
  phone.batches.push([
    { id: 1, type: "key", key: "Escape" },
    { id: 2, type: "key", key: "ArrowDown" },
  ]);
  await expect(page.locator('[data-focus="home-movie:693134"]')).toBeFocused();
});

test("phone polling does not rerender the application", async ({ page }) => {
  await directHost(page);
  await mockPhone(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  const before = await page.evaluate(
    () =>
      (window as unknown as { cinesphereRenders?: number }).cinesphereRenders,
  );
  await page.waitForTimeout(1600);
  const after = await page.evaluate(
    () =>
      (window as unknown as { cinesphereRenders?: number }).cinesphereRenders,
  );
  expect((after ?? 0) - (before ?? 0)).toBeLessThanOrEqual(1);
});

test("the TV explains the phone limit when another phone cannot pair", async ({
  page,
}) => {
  await directHost(page);
  const phones = Array.from({ length: 8 }, (_, index) => ({
    id: `phone-${index}`,
    name: `Phone ${index + 1}`,
    connected: index === 0,
    lastSeen: index === 0 ? 1 : null,
    lastUsed: 1,
  }));
  await page.route("**/tv/status", (route) =>
    route.fulfill({
      json: { ...status, protocolVersion: 8, pairing: null, phones },
    }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({
      json: { commands: [], paired: true, hostRevision: status.hostRevision },
    }),
  );
  await page.route("**/tv/state", (route) =>
    route.fulfill({ json: { accepted: true } }),
  );
  await page.route("**/tv/pairing", (route) =>
    route.fulfill({
      status: 409,
      json: {
        error: "phone-limit",
        message:
          "This TV remembers up to 8 phones. Forget one before pairing another.",
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "8 phones connected", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Pair another phone", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText(
    "This TV remembers up to 8 phones. Forget one before pairing another.",
  );
});
