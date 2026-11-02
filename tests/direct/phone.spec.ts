import { expect, type Browser, type Page } from "@playwright/test";
import { test } from "../browser/fixtures";
const headers = { "X-CineSphere-TV": "1" };
test.beforeEach(async ({ request }) => {
  await request.post("/tv/disconnect", { headers, data: {} });
});
const appState = (overrides: Record<string, unknown> = {}) => ({
  protocolVersion: 3,
  hostRevision: 0,
  pairing: null,
  pending: null,
  paired: true,
  mode: "app",
  title: "CineSphere",
  fields: [],
  playback: null,
  ...overrides,
});
async function openMockPhone(
  browser: Browser,
  state: object,
  init?: () => void,
) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  const commands: Array<Record<string, any>> = [];
  await phone.addInitScript(() =>
    sessionStorage.setItem("cinesphere-session", "fixture-session"),
  );
  if (init) await phone.addInitScript(init);
  await phone.route("**/api/state", (route) => route.fulfill({ json: state }));
  await phone.route("**/api/command", async (route) => {
    commands.push(route.request().postDataJSON());
    await route.fulfill({ json: { accepted: true, id: commands.length } });
  });
  await phone.goto("/");
  return { context, phone, commands };
}
async function dispatchPointer(
  phone: Page,
  type: string,
  id: number,
  x: number,
  y: number,
) {
  await phone.evaluate(
    ({ type, id, x, y }) => {
      const pad = document.getElementById("touch-surface")!;
      pad.dispatchEvent(
        new PointerEvent(type, {
          pointerId: id,
          clientX: x,
          clientY: y,
          bubbles: true,
          cancelable: true,
          pointerType: "touch",
          isPrimary: id === 1,
        }),
      );
    },
    { type, id, x, y },
  );
}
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
  const duration = await page
    .locator("video")
    .evaluate((v: HTMLVideoElement) => v.duration);
  const target = Math.max(1, Math.floor(duration / 2));
  const seek = phone.locator("#seek");
  await expect(seek).toBeVisible();
  await seek.evaluate((element: HTMLInputElement, value: number) => {
    element.value = String(value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  }, target);
  await phone.waitForTimeout(1000);
  expect(Number(await seek.inputValue())).toBe(target);
  await seek.evaluate(() => {
    document
      .getElementById("seek")!
      .dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate(
          (v: HTMLVideoElement, value: number) =>
            Math.abs(v.currentTime - value),
          target,
        ),
    )
    .toBeLessThan(1.5);
  await context.close();
});

test("the scrubber handles an unknown duration", async ({ browser }) => {
  const { context, phone } = await openMockPhone(
    browser,
    appState({
      playback: { playing: false, time: 0, duration: 0, muted: false },
    }),
  );
  await expect(phone.locator("#seek")).toHaveAttribute("max", "0");
  expect(await phone.locator("#seek").inputValue()).toBe("0");
  const seekBox = (await phone.locator("#seek").boundingBox())!;
  expect(seekBox.height).toBeGreaterThanOrEqual(40);
  await context.close();
});

test("provider playback shows the scrubber and sends an absolute position", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      mode: "provider",
      playback: { playing: true, time: 60, duration: 120, muted: false },
    }),
  );
  await expect(phone.locator("#playback")).toBeVisible();
  await expect(phone.locator("#seek")).toHaveAttribute("max", "120");
  await expect(phone.locator("#seek-time")).toHaveText("1:00 / 2:00");
  await phone.locator("#seek").evaluate((element: HTMLInputElement) => {
    element.value = "90";
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect
    .poll(() =>
      commands.filter((c) => c.type === "position").map((c) => c.position),
    )
    .toContain(90);
  await context.close();
});

test("a two-finger swipe seeks during provider playback", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      mode: "provider",
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  await dispatchPointer(phone, "pointerdown", 1, 100, 300);
  await dispatchPointer(phone, "pointerdown", 2, 140, 300);
  await dispatchPointer(phone, "pointermove", 1, 180, 300);
  await dispatchPointer(phone, "pointermove", 2, 220, 300);
  await dispatchPointer(phone, "pointerup", 1, 180, 300);
  await dispatchPointer(phone, "pointerup", 2, 220, 300);
  await expect
    .poll(() =>
      commands
        .filter((c) => c.type === "seek")
        .reduce((sum, c) => sum + (c.delta || 0), 0),
    )
    .toBeGreaterThanOrEqual(10);
  expect(commands.some((c) => c.type === "key")).toBe(false);
  await context.close();
});

test("the scrubber holds a dragged position while the TV catches up", async ({
  browser,
}) => {
  const { context, phone } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  const seek = phone.locator("#seek");
  await seek.evaluate((element: HTMLInputElement) => {
    element.value = "90";
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await phone.waitForTimeout(1200);
  expect(Number(await seek.inputValue())).toBe(90);
  await context.close();
});

test("holding an arrow repeats it and holding OK does not", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(browser, appState());
  const right = phone.getByRole("button", { name: "Right", exact: true });
  const box = (await right.boundingBox())!;
  await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  await phone.mouse.up();
  await expect
    .poll(() => commands.filter((c) => c.key === "ArrowRight").length)
    .toBeGreaterThanOrEqual(2);

  const ok = phone.getByRole("button", { name: "OK", exact: true });
  const okBox = (await ok.boundingBox())!;
  await phone.mouse.move(okBox.x + okBox.width / 2, okBox.y + okBox.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  await phone.mouse.up();
  await expect
    .poll(() => commands.filter((c) => c.key === "Enter").length)
    .toBe(1);
  await context.close();
});

test("releasing a held arrow outside the button stops the repeat", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(browser, appState());
  const right = phone.getByRole("button", { name: "Right", exact: true });
  const box = (await right.boundingBox())!;
  await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  const sent = commands.filter((c) => c.key === "ArrowRight").length;
  expect(sent).toBeGreaterThanOrEqual(2);
  await phone.mouse.move(box.x + box.width / 2 + 250, box.y + box.height / 2);
  await phone.mouse.up();
  await phone.waitForTimeout(500);
  expect(commands.filter((c) => c.key === "ArrowRight").length).toBe(sent);
  await context.close();
});

test("discrete commands vibrate once but repeats do not", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.addInitScript(() => {
    sessionStorage.setItem("cinesphere-session", "fixture-session");
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: () => {
        (window as any).vibrations = ((window as any).vibrations || 0) + 1;
        return true;
      },
    });
  });
  await phone.route("**/api/state", (route) =>
    route.fulfill({ json: appState() }),
  );
  await phone.route("**/api/command", (route) =>
    route.fulfill({ json: { accepted: true, id: 1 } }),
  );
  await phone.goto("/");
  const right = phone.getByRole("button", { name: "Right", exact: true });
  const box = (await right.boundingBox())!;
  await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  await phone.mouse.up();
  await expect
    .poll(() => phone.evaluate(() => (window as any).vibrations || 0))
    .toBe(1);
  await context.close();
});

test("continuous gestures do not vibrate", async ({ browser }) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState(),
    () => {
      Object.defineProperty(navigator, "vibrate", {
        configurable: true,
        value: () => {
          (window as any).vibrations = ((window as any).vibrations || 0) + 1;
          return true;
        },
      });
    },
  );
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 100, 300);
  await dispatchPointer(phone, "pointermove", 1, 160, 300);
  await dispatchPointer(phone, "pointerup", 1, 160, 300);
  await dispatchPointer(phone, "pointerdown", 1, 100, 400);
  await dispatchPointer(phone, "pointerdown", 2, 140, 400);
  await dispatchPointer(phone, "pointermove", 1, 180, 400);
  await dispatchPointer(phone, "pointermove", 2, 220, 400);
  await dispatchPointer(phone, "pointerup", 1, 180, 400);
  await dispatchPointer(phone, "pointerup", 2, 220, 400);
  await expect
    .poll(() => commands.filter((c) => c.key === "ArrowRight").length)
    .toBe(1);
  await expect.poll(() => commands.some((c) => c.type === "seek")).toBe(true);
  expect(await phone.evaluate(() => (window as any).vibrations || 0)).toBe(0);
  await context.close();
});

test("a stalled command keeps one repeat in flight", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.addInitScript(() => {
    sessionStorage.setItem("cinesphere-session", "fixture-session");
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: () => {
        (window as any).vibrations = ((window as any).vibrations || 0) + 1;
        return true;
      },
    });
  });
  let sent = 0;
  await phone.route("**/api/state", (route) =>
    route.fulfill({ json: appState() }),
  );
  await phone.route("**/api/command", async () => {
    sent++;
    await new Promise(() => {});
  });
  await phone.goto("/");
  const right = phone.getByRole("button", { name: "Right", exact: true });
  const box = (await right.boundingBox())!;
  await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  await phone.mouse.up();
  await phone.waitForTimeout(400);
  expect(sent).toBe(1);
  expect(await phone.evaluate(() => (window as any).vibrations || 0)).toBe(1);
  await context.close();
});

test("an edge swipe sends Back", async ({ browser }) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 4, 300);
  await dispatchPointer(phone, "pointermove", 1, 100, 300);
  await dispatchPointer(phone, "pointerup", 1, 100, 300);
  await expect
    .poll(() => commands.filter((c) => c.key === "Escape").length)
    .toBe(1);
  await context.close();
});

test("a two-finger swipe seeks without a navigation step", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 100, 300);
  await dispatchPointer(phone, "pointerdown", 2, 140, 300);
  await dispatchPointer(phone, "pointermove", 1, 180, 300);
  await dispatchPointer(phone, "pointermove", 2, 220, 300);
  await dispatchPointer(phone, "pointerup", 1, 180, 300);
  await dispatchPointer(phone, "pointerup", 2, 220, 300);
  await expect
    .poll(() =>
      commands
        .filter((c) => c.type === "seek")
        .reduce((sum, c) => sum + (c.delta || 0), 0),
    )
    .toBeGreaterThanOrEqual(10);
  expect(commands.some((c) => c.type === "key")).toBe(false);
  await context.close();
});

test("a two-finger tap toggles playback", async ({ browser }) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 100, 300);
  await dispatchPointer(phone, "pointerdown", 2, 140, 300);
  await dispatchPointer(phone, "pointerup", 1, 100, 300);
  await dispatchPointer(phone, "pointerup", 2, 140, 300);
  await expect.poll(() => commands.some((c) => c.type === "pause")).toBe(true);
  expect(commands.some((c) => c.key === "Enter")).toBe(false);
  await context.close();
});

test("a second finger cancels an in-progress navigation swipe", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(browser, appState());
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 100, 300);
  await dispatchPointer(phone, "pointermove", 1, 160, 300);
  await expect
    .poll(() => commands.filter((c) => c.key === "ArrowRight").length)
    .toBe(1);
  await dispatchPointer(phone, "pointerdown", 2, 180, 300);
  await dispatchPointer(phone, "pointerup", 2, 180, 300);
  await dispatchPointer(phone, "pointermove", 1, 220, 300);
  await dispatchPointer(phone, "pointerup", 1, 220, 300);
  expect(commands.filter((c) => c.key === "ArrowRight").length).toBe(1);
  await context.close();
});

test("the phone shows connection latency", async ({ browser }) => {
  const { context, phone } = await openMockPhone(browser, appState());
  await expect(phone.locator("#link")).toBeVisible();
  await expect(phone.locator("#link")).toHaveClass(/good/);
  await expect(phone.locator("#link")).toHaveText(/\d+ ms/);
  await context.close();
});

test("polling pauses while hidden and resumes on return", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  let polls = 0;
  await phone.addInitScript(() =>
    sessionStorage.setItem("cinesphere-session", "fixture-session"),
  );
  await phone.route("**/api/state", (route) => {
    polls++;
    return route.fulfill({ json: appState() });
  });
  await phone.route("**/api/command", (route) =>
    route.fulfill({ json: { accepted: true, id: 1 } }),
  );
  await phone.goto("/");
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  const before = polls;
  await phone.evaluate(() => {
    let hidden = true;
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });
    (window as any).setHidden = (value: boolean) => {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    };
    (window as any).setHidden(true);
  });
  await phone.waitForTimeout(1800);
  expect(polls - before).toBeLessThanOrEqual(1);

  await phone.evaluate(() => (window as any).setHidden(false));
  await expect.poll(() => polls, { timeout: 3000 }).toBeGreaterThan(before + 1);
  await context.close();
});

test("a provider tap clicks without moving the cursor", async ({ browser }) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({ mode: "provider" }),
  );
  await dispatchPointer(phone, "pointerdown", 1, 120, 320);
  await dispatchPointer(phone, "pointerup", 1, 120, 320);
  await expect
    .poll(() => commands.filter((c) => c.type === "click").length)
    .toBe(1);
  expect(commands.some((c) => c.type === "pointer")).toBe(false);
  await context.close();
});

test("a provider drag moves the cursor without clicking", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({ mode: "provider" }),
  );
  await dispatchPointer(phone, "pointerdown", 1, 120, 320);
  await dispatchPointer(phone, "pointermove", 1, 200, 320);
  await dispatchPointer(phone, "pointerup", 1, 200, 320);
  await expect
    .poll(() => commands.some((c) => c.type === "pointer"))
    .toBe(true);
  expect(commands.some((c) => c.type === "click")).toBe(false);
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
  await expect(phone.locator("#touch-surface")).toBeVisible();
  await expect(phone.locator("#touchpad")).toHaveCount(0);
  const surface = (await phone.locator("#touch-surface").boundingBox())!;
  expect(surface.height).toBeGreaterThanOrEqual(340);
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
  await expect(phone.locator("#touch-surface")).toBeVisible();
  await expect(phone.locator("#swipepad")).toHaveCount(0);
  await expect(
    phone.getByRole("button", { name: "Click at cursor" }),
  ).toBeHidden();
  const surface = (await phone.locator("#touch-surface").boundingBox())!;
  expect(surface.height).toBeGreaterThanOrEqual(340);
  await expect(phone.locator(".dpad")).toBeHidden();
  const pad = phone.locator("#touch-surface");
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
  await expect(phone.locator("#touch-surface")).toBeVisible();
  await expect(phone.locator(".dpad")).toBeHidden();
  await phone.getByRole("button", { name: "Buttons", exact: true }).click();
  await expect(phone.locator(".dpad")).toBeVisible();
  await expect(phone.locator("#touch-surface")).toBeHidden();
  await context.close();
});
