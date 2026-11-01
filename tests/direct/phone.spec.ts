import { expect, type Browser, type Page } from "@playwright/test";
import { test } from "../browser/fixtures";
const headers = { "X-CineSphere-TV": "1" };
test.beforeEach(async ({ request }) => {
  await request.post("/tv/disconnect", { headers, data: {} });
});
async function connect(tv: Page, browser: Browser, onboarding = false) {
  await tv.goto("/app/index.html");
  if (!onboarding) {
    await expect(tv.locator('[data-focus="hero-details"]')).toBeFocused();
    await expect(tv.locator('[data-focus="phone-connect"]')).toHaveCount(0);
    await tv.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(
      tv.locator('.settings-page [data-focus="phone-connect"]'),
    ).toBeVisible();
    await expect(tv.locator('[data-focus="phone-connect"]')).toBeFocused();
  }
  await tv.getByRole("button", { name: "Connect phone", exact: true }).click();
  await expect(
    tv.getByRole("img", { name: "Scan with your phone to request pairing" }),
  ).toBeVisible();
  await tv.screenshot({ path: "artifacts/direct-qr-tv.png" });
  const response = await tv.request.get("/tv/status", { headers });
  const status = await response.json();
  const url = new URL(status.pairing.url);
  url.hostname = "127.0.0.1";
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.addInitScript(() =>
    sessionStorage.setItem("cinesphere-session", "stale-prior-session"),
  );
  await phone.goto(url.href);
  await phone.getByLabel("Phone name").fill("Test phone");
  await phone.getByRole("button", { name: "Request connection" }).click();
  await expect(phone.locator("#confirmation")).toContainText(
    "Confirmation code:",
  );
  await expect(tv.getByText("Test phone wants to connect")).toBeVisible();
  await tv.screenshot({ path: "artifacts/direct-pairing-tv.png" });
  await phone.screenshot({ path: "artifacts/direct-pairing-phone.png" });
  const code = await tv.locator(".phone-code").innerText();
  await expect(phone.locator("#confirmation")).toContainText(code);
  await tv.getByRole("button", { name: "Approve phone", exact: true }).click();
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  await tv.getByRole("button", { name: "Close", exact: true }).click();
  if (!onboarding)
    await tv.getByRole("button", { name: "Home", exact: true }).click();
  return { phone, context };
}

test("real LAN server pairs by TV approval, sends search text and navigates Back", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(phone.locator("#text-controls")).toBeVisible();
  await expect(phone.locator("#field")).toHaveValue("search-input");
  await phone.getByLabel("Text to send").fill("dune");
  await phone.getByRole("button", { name: "Replace field text" }).click();
  await expect(page.getByLabel("Search movies and TV shows")).toHaveValue(
    "dune",
  );
  await expect(
    page.locator(".search-results .media-card").first(),
  ).toBeVisible();
  await phone.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "On-screen keyboard" }),
  ).toHaveCount(0);
  await phone.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeVisible();
  await context.close();
});

test("phone enters secrets without receiving TV values and disconnect revokes control", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(phone.locator("#text-controls")).toBeVisible();
  await expect(phone.getByLabel("Text to send")).toHaveAttribute(
    "type",
    "password",
  );
  await expect(phone.getByLabel("Text to send")).toHaveValue("");
  await phone.getByLabel("Text to send").fill("phone-token-not-saved");
  await phone.getByRole("button", { name: "Replace field text" }).click();
  await expect(page.getByLabel("TMDB Read Access Token")).toHaveValue(
    "phone-token-not-saved",
  );
  await page
    .getByRole("button", { name: "Phone connected", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Disconnect phone", exact: true })
    .click();
  await expect(phone.locator("#connection")).toContainText("Disconnected");
  await expect(
    phone.getByRole("button", { name: "OK", exact: true }),
  ).toBeHidden();
  await context.close();
});

test("Back rejects a pending phone request instead of navigating behind the modal", async ({
  page,
  browser,
}) => {
  await page.goto("/app/index.html");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Connect phone", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Scan with your phone to request pairing" }),
  ).toBeVisible();
  const status = await (
    await page.request.get("/tv/status", { headers })
  ).json();
  const url = new URL(status.pairing.url);
  url.hostname = "127.0.0.1";
  const context = await browser.newContext();
  const phone = await context.newPage();
  await phone.goto(url.href);
  await phone.getByRole("button", { name: "Request connection" }).click();
  await expect(
    page.getByRole("button", { name: "Approve phone", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Connect your phone" }),
  ).toHaveCount(0);
  await expect(phone.locator("#error")).toContainText("rejected or expired");
  await expect(page.locator(".settings-page h1")).toHaveText("Settings");
  await context.close();
});

test("phone controls native playback and TV mute UI stays in sync", async ({
  page,
  browser,
}) => {
  const { readFile } = await import("node:fs/promises");
  const bytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/direct.mp4", (route) =>
    route.fulfill({
      contentType: "video/mp4",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: bytes,
    }),
  );
  const { phone, context } = await connect(page, browser);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-native"]').click();
  await expect(
    page.locator('[data-focus="settings-provider-native"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("https://media.test/direct.mp4");
  await page.locator('[data-focus="source-play"]').click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => !v.paused),
    )
    .toBe(true);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.loop = true;
  });
  await expect(phone.locator("#playback")).toBeVisible();
  await phone.getByRole("button", { name: "Pause", exact: true }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
    )
    .toBe(true);
  await phone
    .getByRole("button", { name: "Mute / unmute", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Unmute", exact: true }),
  ).toBeVisible();
  await phone.getByRole("button", { name: "Play", exact: true }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => !v.paused),
    )
    .toBe(true);
  await context.close();
});

test("phone touchpad preserves a fast drag and sends click after its final movement", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  const commands: Array<{ type: string; dx?: number; dy?: number }> = [];
  await phone.addInitScript(() =>
    sessionStorage.setItem("cinesphere-session", "fixture-session"),
  );
  await phone.route("**/api/state", (route) =>
    route.fulfill({
      json: { mode: "provider", title: "Provider", fields: [], playback: null },
    }),
  );
  await phone.route("**/api/command", async (route) => {
    commands.push(route.request().postDataJSON());
    await new Promise((resolve) => setTimeout(resolve, 80));
    await route.fulfill({ json: { accepted: true, id: commands.length } });
  });
  await phone.goto("/");
  const pad = phone.getByRole("region", { name: "Swipe to move TV cursor" });
  await expect(pad).toBeVisible();
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await phone.mouse.move(box.x + 20, box.y + 30);
  await phone.mouse.down();
  await phone.mouse.move(box.x + 140, box.y + 30, { steps: 24 });
  await phone.mouse.up();
  await phone.getByRole("button", { name: "Click at cursor" }).click();
  await expect
    .poll(() =>
      commands
        .filter((c) => c.type === "pointer")
        .reduce((sum, c) => sum + (c.dx || 0), 0),
    )
    .toBe(120);
  await expect.poll(() => commands[commands.length - 1]?.type).toBe("click");
  expect(commands.filter((c) => c.type === "click")).toHaveLength(1);
  await context.close();
});

test("phone can pair during first-run setup and enter the TMDB token", async ({
  page,
  browser,
}) => {
  await page.goto("/app/index.html");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("cinesphere", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("settings", "readwrite");
          tx.objectStore("settings").put({ token: "" }, "preferences");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  const { phone, context } = await connect(page, browser, true);
  await page.getByRole("button", { name: "Get started", exact: true }).click();
  await expect(phone.locator("#text-controls")).toBeVisible();
  await expect(phone.getByLabel("Text to send")).toHaveAttribute(
    "type",
    "password",
  );
  await phone.getByLabel("Text to send").fill("fixture-token");
  await phone.getByRole("button", { name: "Replace field text" }).click();
  await expect(page.getByLabel("TMDB Read Access Token")).toHaveValue(
    "fixture-token",
  );
  await page.locator('[data-focus="onboarding-connect"]').click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeVisible();
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  await context.close();
});

test("phone switches between buttons and a navigation touchpad", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  const commands: Array<{ type: string; key?: string }> = [];
  await phone.addInitScript(() =>
    sessionStorage.setItem("cinesphere-session", "fixture-session"),
  );
  await phone.route("**/api/state", (route) =>
    route.fulfill({
      json: { mode: "app", title: "Browse", fields: [], playback: null },
    }),
  );
  await phone.route("**/api/command", async (route) => {
    commands.push(route.request().postDataJSON());
    await new Promise((resolve) => setTimeout(resolve, 40));
    await route.fulfill({ json: { accepted: true, id: commands.length } });
  });
  await phone.goto("/");
  await expect(phone.locator("#controls")).toBeVisible();
  await expect(phone.locator('[data-key="ArrowUp"]')).toBeVisible();
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await expect(phone.locator("#swipepad")).toBeVisible();
  await expect(phone.locator(".dpad")).toBeHidden();
  const pad = phone.locator("#swipepad");
  const box = (await pad.boundingBox())!;
  await phone.mouse.move(box.x + 60, box.y + 60);
  await phone.mouse.down();
  await phone.mouse.move(box.x + 120, box.y + 60, { steps: 8 });
  await phone.mouse.up();
  await expect
    .poll(
      () => commands.filter((command) => command.key === "ArrowRight").length,
    )
    .toBeGreaterThan(0);
  expect(commands.filter((command) => command.key === "Enter")).toHaveLength(0);
  await phone.mouse.click(box.x + 80, box.y + 80);
  await expect
    .poll(() => commands.filter((command) => command.key === "Enter").length)
    .toBe(1);
  await phone.reload();
  await expect(phone.locator("#swipepad")).toBeVisible();
  await expect(phone.locator(".dpad")).toBeHidden();
  await phone.getByRole("button", { name: "Buttons", exact: true }).click();
  await expect(phone.locator(".dpad")).toBeVisible();
  await expect(phone.locator("#swipepad")).toBeHidden();
  await context.close();
});
