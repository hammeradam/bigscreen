import { expect, type Browser, type Page } from "@playwright/test";
import QRCode from "qrcode";
import { test } from "../browser/fixtures";
const headers = { "X-CineSphere-TV": "1" };
test.beforeEach(async ({ request }) => {
  await request.post("/tv/disconnect", { headers, data: {} });
});
const appState = (overrides: Record<string, unknown> = {}) => ({
  protocolVersion: 5,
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
  routes?: (phone: Page) => Promise<void>,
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
  if (routes) await routes(phone);
  await phone.goto("/");
  // Pointer dispatch bypasses Playwright's auto-wait for enabled controls.
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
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
async function connect(
  tv: Page,
  browser: Browser,
  onboarding = false,
  phoneName = "Test phone",
) {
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
  if (!process.env.CI)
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
  await phone.getByLabel("Phone name").fill(phoneName);
  await phone.getByRole("button", { name: "Request connection" }).click();
  await expect(phone.locator("#confirmation")).toContainText(
    "Confirmation code:",
  );
  await expect(tv.getByText(`${phoneName} wants to connect`)).toBeVisible();
  if (!process.env.CI) {
    await tv.screenshot({ path: "artifacts/direct-pairing-tv.png" });
    await phone.screenshot({ path: "artifacts/direct-pairing-phone.png" });
  }
  const code = await tv.locator(".phone-code").innerText();
  await expect(phone.locator("#confirmation")).toContainText(code);
  await tv.getByRole("button", { name: "Approve phone", exact: true }).click();
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  await tv.getByRole("button", { name: "Close", exact: true }).click();
  if (!onboarding)
    await tv.getByRole("button", { name: "Home", exact: true }).click();
  return { phone, context };
}

async function openPairingCode(tv: Page) {
  await tv.goto("/app/index.html");
  await expect(tv.locator('[data-focus="hero-details"]')).toBeFocused();
  await tv.getByRole("button", { name: "Settings", exact: true }).click();
  await tv.getByRole("button", { name: "Connect phone", exact: true }).click();
  await expect(
    tv.getByRole("img", { name: "Scan with your phone to request pairing" }),
  ).toBeVisible();
  const response = await tv.request.get("/tv/status", { headers });
  const status = await response.json();
  return new URL(status.pairing.url).href;
}

test("phone scans the pairing QR with the in-app camera", async ({
  page,
  browser,
}) => {
  const pairingUrl = await openPairingCode(page);
  const image = await QRCode.toBuffer(pairingUrl, {
    width: 512,
    margin: 4,
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.goto("/");
  await expect(phone.locator("#pairing")).toBeVisible();
  await expect(
    phone.getByRole("button", { name: "Request connection" }),
  ).toBeDisabled();
  await phone.locator("#scan-code-input").setInputFiles({
    name: "pairing.png",
    mimeType: "image/png",
    buffer: image,
  });
  await expect(phone.locator("#scan-status")).toContainText("Code scanned");
  await phone.getByLabel("Phone name").fill("Scanner phone");
  await phone.getByRole("button", { name: "Request connection" }).click();
  await expect(phone.locator("#confirmation")).toContainText(
    "Confirmation code:",
  );
  await expect(page.getByText("Scanner phone wants to connect")).toBeVisible();
  const code = await page.locator(".phone-code").innerText();
  await expect(phone.locator("#confirmation")).toContainText(code);
  await page
    .getByRole("button", { name: "Approve phone", exact: true })
    .click();
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  await context.close();
});

test("real LAN server pairs by TV approval, sends search text and navigates Back", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(phone.locator("#text-controls")).toBeVisible();
  await expect(phone.locator("#field")).toHaveValue("search-input");
  await expect(
    phone.getByRole("button", { name: "Next field", exact: true }),
  ).toHaveCount(0);
  await expect(
    phone.getByRole("button", { name: "Previous field", exact: true }),
  ).toHaveCount(0);
  await expect(phone.getByLabel("Text to send")).toHaveAccessibleDescription(
    "Typing appears on your TV as you type.",
  );
  await phone.getByLabel("Text to send").pressSequentially("dune");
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

test("live typing sends inserts, backspaces, field moves and submit", async ({
  browser,
}) => {
  const state = appState({
    protocolVersion: 6,
    fields: [
      { id: "search", label: "Search", type: "text" },
      { id: "url", label: "URL", type: "url" },
    ],
  });
  const { context, phone, commands } = await openMockPhone(browser, state);
  const input = phone.getByLabel("Text to send");
  await input.fill("dune");
  await expect
    .poll(() => {
      const inserts = commands.filter((entry) => entry.type === "insert");
      return inserts[inserts.length - 1];
    })
    .toMatchObject({ type: "insert", fieldId: "search", text: "dune" });
  await input.press("Backspace");
  await input.press("Backspace");
  await expect
    .poll(() =>
      commands
        .filter((entry) => entry.type === "backspace")
        .reduce((total, entry) => total + (entry.count ?? 1), 0),
    )
    .toBe(2);
  await phone.getByRole("button", { name: "Next field" }).click();
  await expect(input).toHaveAttribute("type", "url");
  await expect
    .poll(() => {
      const fields = commands.filter((entry) => entry.type === "field");
      return fields[fields.length - 1];
    })
    .toMatchObject({ type: "field", direction: "next" });
  await expect(phone.locator("#field")).toHaveValue("url");
  await phone.getByRole("button", { name: "Submit" }).click();
  await expect
    .poll(() => commands.filter((entry) => entry.type === "submit").length)
    .toBe(1);
  await expect
    .poll(() => commands.filter((entry) => entry.type === "text").length)
    .toBe(0);
  await context.close();
});

test("phone adjusts volume and confirms TV power off", async ({ browser }) => {
  const state = appState({
    protocolVersion: 7,
    device: {
      volume: { level: 20, max: 100, muted: false },
      canPowerOff: true,
    },
  });
  const { context, phone, commands } = await openMockPhone(
    browser,
    state,
    undefined,
    async (phone) => {
      await phone.route("**/api/events", (route) =>
        route.fulfill({ json: { unsupported: true } }),
      );
    },
  );
  await phone.getByRole("button", { name: "Volume up" }).click();
  await expect
    .poll(() => commands.find((entry) => entry.type === "volume")?.action)
    .toBe("up");
  await phone.getByRole("button", { name: "Mute" }).click();
  await expect
    .poll(
      () =>
        commands.filter(
          (entry) => entry.type === "volume" && entry.action === "mute",
        ).length,
    )
    .toBe(1);
  await phone.getByRole("button", { name: "Turn off TV" }).click();
  await expect(
    phone.getByRole("button", { name: "Turn off", exact: true }),
  ).toBeVisible();
  const cancel = phone.getByRole("button", { name: "Cancel", exact: true });
  const power = phone.getByRole("button", { name: "Turn off TV", exact: true });
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(power).toBeFocused();
  await power.click();
  await cancel.press("Escape");
  await expect(power).toBeFocused();
  await phone.clock.install();
  await power.click();
  await phone.clock.fastForward(6100);
  await expect(power).toBeFocused();
  await power.click();
  const volumeUp = phone.getByRole("button", { name: "Volume up" });
  await volumeUp.focus();
  await phone.clock.fastForward(6100);
  await expect(volumeUp).toBeFocused();
  expect(commands.some((entry) => entry.type === "power")).toBe(false);
  await power.click();
  await phone.getByRole("button", { name: "Turn off", exact: true }).click();
  await expect
    .poll(() => commands.find((entry) => entry.type === "power")?.action)
    .toBe("off");
  await context.close();
});

test("real LAN server pushes TV changes without phone polling", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  let polls = 0;
  // With a live stream the phone must never ask for /api/state. Aborting it
  // proves the change below arrived over the push connection.
  await phone.route("**/api/state", (route) => {
    polls++;
    return route.abort();
  });
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(phone.locator("#text-controls")).toBeVisible();
  await page.keyboard.press("Escape");
  // Wait for the keyboard state to settle; two back presses in the same tick
  // both close the keyboard and never leave the search page.
  await expect(
    page.getByRole("region", { name: "On-screen keyboard" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(phone.locator("#text-controls")).toBeHidden();
  expect(polls).toBe(0);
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
    .getByRole("button", { name: "Forget Test phone", exact: true })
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

test("phone controls native playback and video mute stays in sync", async ({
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
    .getByRole("button", { name: "Mute video audio", exact: true })
    .click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.muted),
    )
    .toBe(true);
  await expect(
    phone.getByRole("button", { name: "Mute video audio", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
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

test("a cast notice is shown without masking errors", async ({ browser }) => {
  const { context, phone } = await openMockPhone(
    browser,
    appState({ notice: "That episode is not available." }),
  );
  await expect(phone.locator("#notice")).toHaveText(
    "That episode is not available.",
  );
  await expect(phone.locator("#error")).toHaveText("");
  await context.close();
});

test("the phone reconnects from a stored local token", async ({ browser }) => {
  const { context, phone } = await openStoredPhone(browser, appState());
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  await expect(phone.locator("#pairing")).toBeHidden();
  await phone.reload();
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  await context.close();
});

test("a paused TV keeps the stored token and says so", async ({ browser }) => {
  const { context, phone } = await openStoredPhone(
    browser,
    appState(),
    async (page) => {
      await page.unroute("**/api/state");
      await page.route("**/api/state", (route) =>
        route.fulfill({ status: 503, json: { error: "sleeping" } }),
      );
    },
  );
  await expect(phone.locator("#error")).toContainText(
    "The TV app is paused. Open CineSphere on the TV.",
  );
  await expect(phone.locator("#pairing")).toBeHidden();
  expect(
    await phone.evaluate(() => localStorage.getItem("cinesphere-session")),
  ).toBe("fixture-session");
  await expect(
    phone.getByRole("button", { name: "Disconnect phone" }),
  ).toBeEnabled();
  await context.close();
});

test("disconnect clears the stored local token", async ({ browser }) => {
  const { context, phone } = await openStoredPhone(
    browser,
    appState(),
    async (page) => {
      await page.route("**/api/disconnect", (route) =>
        route.fulfill({ json: { accepted: true } }),
      );
    },
  );
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  await phone.getByRole("button", { name: "Disconnect phone" }).click();
  await expect
    .poll(() =>
      phone.evaluate(() => localStorage.getItem("cinesphere-session")),
    )
    .toBeNull();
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

const nowPlaying = {
  title: "The Last of Us",
  poster: "https://image.tmdb.org/t/p/w342/poster.jpg",
  type: "tv",
  season: 2,
  episode: 5,
  episodeTitle: "When We Are in Need",
  hasNext: true,
};

test("shows the now-playing card and sends next", async ({ browser }) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      mode: "provider",
      title: "VidSrc player",
      nowPlaying,
      playback: { playing: true, time: 60, duration: 120, muted: false },
    }),
  );
  await expect(phone.locator("#now-playing h3")).toHaveText("The Last of Us");
  await expect(phone.locator("#now-playing img")).toHaveAttribute(
    "src",
    nowPlaying.poster,
  );
  await expect(phone.locator("#now-playing")).toContainText(
    "S2 · E5 · When We Are in Need",
  );
  await expect(
    phone.locator("#now-playing [role=progressbar]"),
  ).toHaveAttribute("aria-valuenow", "60");
  await expect(
    phone.locator("#now-playing [role=progressbar]"),
  ).toHaveAttribute("aria-valuemax", "120");
  await phone.getByRole("button", { name: "Next episode" }).click();
  await expect
    .poll(() => commands.some((command) => command.type === "next"))
    .toBe(true);
  await context.close();
});

test("hides the now-playing card without now-playing and hides next for movies", async ({
  browser,
}) => {
  const absent = await openMockPhone(browser, appState());
  await expect(absent.phone.locator("#now-playing")).toBeHidden();
  await absent.context.close();

  const movie = await openMockPhone(
    browser,
    appState({
      mode: "provider",
      nowPlaying: {
        ...nowPlaying,
        type: "movie",
        season: null,
        episode: null,
        episodeTitle: null,
        hasNext: false,
      },
    }),
  );
  await expect(movie.phone.locator("#now-playing h3")).toHaveText(
    "The Last of Us",
  );
  await expect(movie.phone.locator("#now-playing p")).toHaveCount(0);
  await expect(
    movie.phone.getByRole("button", { name: "Next episode" }),
  ).toHaveCount(0);
  await movie.context.close();
});

test("hides next when the phone disconnects", async ({ browser }) => {
  const { context, phone } = await openMockPhone(
    browser,
    appState({
      mode: "provider",
      nowPlaying,
      playback: { playing: true, time: 60, duration: 120, muted: false },
    }),
  );
  await expect(
    phone.getByRole("button", { name: "Next episode" }),
  ).toBeVisible();
  await phone.unroute("**/api/state");
  await phone.route("**/api/state", (route) =>
    route.fulfill({ status: 503, json: { error: "sleeping" } }),
  );
  await expect(phone.locator("#connection")).toContainText("Disconnected", {
    timeout: 5000,
  });
  await expect(phone.locator("#now-playing")).toBeVisible();
  await expect(phone.getByRole("button", { name: "Next episode" })).toHaveCount(
    0,
  );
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

async function openStoredPhone(
  browser: Browser,
  state: object,
  routes?: (phone: Page) => Promise<void>,
) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  const commands: Array<Record<string, any>> = [];
  await phone.addInitScript(() =>
    localStorage.setItem("cinesphere-session", "fixture-session"),
  );
  await phone.route("**/api/state", (route) => route.fulfill({ json: state }));
  await phone.route("**/api/command", async (route) => {
    commands.push(route.request().postDataJSON());
    await route.fulfill({ json: { accepted: true, id: commands.length } });
  });
  if (routes) await routes(phone);
  await phone.goto("/");
  return { context, phone, commands };
}

const movieSummary = {
  type: "movie",
  id: 348,
  title: "Alien",
  year: 1979,
  rating: 8.1,
};
const showSummary = {
  type: "tv",
  id: 1399,
  title: "Severance",
  year: 2022,
  rating: 8.7,
};
const catalogRoutes =
  (details: Record<string, unknown>, episodes: unknown[] = []) =>
  async (phone: Page) => {
    const authorized = (route: import("@playwright/test").Route) =>
      route.request().headers()["authorization"] === "Bearer fixture-session";
    await phone.route("**/api/catalog/trending", (route) =>
      authorized(route)
        ? route.fulfill({ json: { results: [movieSummary, showSummary] } })
        : route.fulfill({ status: 401, json: { error: "unauthorized" } }),
    );
    await phone.route("**/api/catalog/search**", (route) =>
      authorized(route)
        ? route.fulfill({ json: { results: [movieSummary, showSummary] } })
        : route.fulfill({ status: 401, json: { error: "unauthorized" } }),
    );
    await phone.route("**/api/catalog/title**", (route) =>
      authorized(route)
        ? route.fulfill({ json: details })
        : route.fulfill({ status: 401, json: { error: "unauthorized" } }),
    );
    await phone.route("**/api/catalog/season**", (route) =>
      authorized(route)
        ? route.fulfill({ json: { episodes } })
        : route.fulfill({ status: 401, json: { error: "unauthorized" } }),
    );
  };

test("browse searches and casts a movie", async ({ browser }) => {
  const movieDetails = {
    summary: movieSummary,
    overview: "A crew answers a distress call.",
    genres: ["Horror"],
    runtime: 117,
    seasons: [],
    progress: {},
  };
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState(),
    undefined,
    catalogRoutes(movieDetails),
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByLabel("Search the TV catalog").fill("alien");
  await phone.getByRole("button", { name: /^Alien/ }).click();
  await phone.getByRole("button", { name: "Play on TV" }).click();
  await expect(phone.getByText("Starting on TV…")).toBeVisible();
  await expect
    .poll(() => commands.find((command) => command.type === "cast"))
    .toMatchObject({
      action: "play",
      titleType: "movie",
      titleId: 348,
    });
  await context.close();
});

test("browse resumes a show at its in-progress episode", async ({
  browser,
}) => {
  const episodes = [1, 2, 3].map((number) => ({
    season: 1,
    number,
    title: `Episode ${number}`,
    airDate: "2022-02-18",
  }));
  const showDetails = {
    summary: showSummary,
    overview: "Work and life are severed.",
    genres: ["Drama"],
    runtime: 50,
    seasons: [{ number: 1, name: "Season 1", episodeCount: 3 }],
    progress: { "tv:1399:1:2": { watched: false, updatedAt: 5 } },
  };
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState(),
    undefined,
    catalogRoutes(showDetails, episodes),
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /Severance/ }).click();
  await expect(
    phone.getByRole("button", { name: "Continue S1E2" }),
  ).toBeVisible();
  await phone.getByRole("button", { name: "Continue S1E2" }).click();
  await expect
    .poll(() => commands.find((command) => command.type === "cast"))
    .toMatchObject({
      action: "play",
      titleType: "tv",
      titleId: 1399,
      season: 1,
      episode: 2,
    });
  await context.close();
});

test("browse can replace a title while the TV is in the player", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({ mode: "provider" }),
    undefined,
    catalogRoutes({ summary: movieSummary, seasons: [], progress: {} }),
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /^Alien/ }).click();
  await phone.getByRole("button", { name: "Play on TV" }).click();
  await expect
    .poll(() => commands.find((command) => command.type === "cast"))
    .toMatchObject({
      action: "play",
      titleType: "movie",
      titleId: movieSummary.id,
    });
  await expect(phone.getByRole("button", { name: "Open on TV" })).toBeEnabled();
  await context.close();
});

test("a season fetch failure leaves the details usable", async ({
  browser,
}) => {
  const showDetails = {
    summary: showSummary,
    overview: "Work and life are severed.",
    seasons: [{ number: 1, name: "Season 1", episodeCount: 3 }],
    progress: {},
  };
  const routes = async (phone: Page) => {
    await catalogRoutes(showDetails)(phone);
    await phone.unroute("**/api/catalog/season**");
    await phone.route("**/api/catalog/season**", (route) =>
      route.fulfill({ status: 502, json: { error: "catalog-unavailable" } }),
    );
  };
  const { context, phone } = await openMockPhone(
    browser,
    appState(),
    undefined,
    routes,
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /Severance/ }).click();
  await expect(phone.getByRole("heading", { name: "Severance" })).toBeVisible();
  await expect(
    phone.getByText("The catalog is unavailable right now."),
  ).toBeVisible();
  await context.close();
});

test("browse opens a movie on the TV through the real host", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  const dune = {
    type: "movie",
    id: 693134,
    title: "Dune: Part Two",
    year: 2024,
  };
  const movieDetails = {
    summary: dune,
    overview: "Paul unites with the Fremen.",
    genres: ["Science Fiction"],
    runtime: 166,
    seasons: [],
    progress: {},
  };
  await phone.route("**/api/catalog/trending", (route) =>
    route.fulfill({ json: { results: [dune] } }),
  );
  await phone.route("**/api/catalog/search**", (route) =>
    route.fulfill({ json: { results: [dune] } }),
  );
  await phone.route("**/api/catalog/title**", (route) =>
    route.fulfill({ json: movieDetails }),
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /Dune: Part Two/ }).click();
  await phone.getByRole("button", { name: "Open on TV" }).click();
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
  await context.close();
});

test("browse plays a show episode on the TV through the real host", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  const show = {
    type: "tv",
    id: 100088,
    title: "The Last of Us",
    year: 2023,
  };
  const details = {
    summary: show,
    overview: "Joel and Ellie travel across America.",
    genres: ["Drama"],
    runtime: 81,
    seasons: [{ number: 1, name: "Season 1", episodeCount: 9 }],
    progress: { "tv:100088:1:1": { watched: true, updatedAt: 5 } },
  };
  const episodes = Array.from({ length: 9 }, (_, index) => ({
    season: 1,
    number: index + 1,
    title: `Episode ${index + 1}`,
    airDate: "2023-01-15",
  }));
  await phone.route("**/api/catalog/trending", (route) =>
    route.fulfill({ json: { results: [show] } }),
  );
  await phone.route("**/api/catalog/search**", (route) =>
    route.fulfill({ json: { results: [show] } }),
  );
  await phone.route("**/api/catalog/title**", (route) =>
    route.fulfill({ json: details }),
  );
  await phone.route("**/api/catalog/season**", (route) =>
    route.fulfill({ json: { episodes } }),
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /The Last of Us/ }).click();
  await phone.getByRole("button", { name: "Play S1E2" }).click();
  await expect(
    page.getByRole("heading", { name: "The Last of Us" }),
  ).toBeVisible();
  await expect(page.getByText("Opening player…")).toBeVisible();
  await context.close();
});

test("the TV forgets a remembered phone from Settings", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Phone connected", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Remembered phones" }),
  ).toBeVisible();
  await expect(
    page.locator(".phone-item").filter({ hasText: "Test phone" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Remembered phones keep access until forgotten. This connection is unencrypted local HTTP.",
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Forget Test phone", exact: true })
    .click();
  await expect(phone.getByLabel("Phone name")).toBeVisible();
  await context.close();
});

test("two phones share the remote and the TV can forget one", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Phone connected", exact: true })
    .click();
  // The approved challenge stays valid, so a second phone can scan the same QR.
  await expect(
    page.getByRole("img", { name: "Scan with your phone to request pairing" }),
  ).toBeVisible();
  const status = await (
    await page.request.get("/tv/status", { headers })
  ).json();
  const url = new URL(status.pairing.url);
  url.hostname = "127.0.0.1";
  const second = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const other = await second.newPage();
  await other.goto(url.href);
  await other.getByLabel("Phone name").fill("Second phone");
  await other.getByRole("button", { name: "Request connection" }).click();
  await expect(other.locator("#confirmation")).toContainText(
    "Confirmation code:",
  );
  await expect(page.getByText("Second phone wants to connect")).toBeVisible();
  await page
    .getByRole("button", { name: "Approve phone", exact: true })
    .click();
  await expect(other.locator("#connection")).toHaveText("Connected to your TV");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Home", exact: true }).click();

  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await other.getByRole("button", { name: "Down", exact: true }).click();
  await expect(page.locator('[data-focus="hero-details"]')).not.toBeFocused();
  await phone.getByRole("button", { name: "Up", exact: true }).click();
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "2 phones connected", exact: true })
    .click();
  const items = page.locator(".phone-item");
  await expect(items).toHaveCount(2);
  await expect(items.filter({ hasText: "Test phone" })).toHaveCount(1);
  await expect(items.filter({ hasText: "Second phone" })).toHaveCount(1);
  await page
    .getByRole("button", { name: "Forget Second phone", exact: true })
    .click();
  await expect(items).toHaveCount(1);
  await expect(items.filter({ hasText: "Test phone" })).toHaveCount(1);
  await expect(other.getByLabel("Phone name")).toBeVisible();

  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await phone.getByRole("button", { name: "Down", exact: true }).click();
  await expect(page.locator('[data-focus="hero-details"]')).not.toBeFocused();
  await second.close();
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

test("catalog retry keeps the search and explains one-character trending results", async ({
  browser,
}) => {
  let searches = 0;
  const summary = { id: 348, type: "movie", title: "Alien", year: 1979 };
  const { context, phone } = await openMockPhone(
    browser,
    appState(),
    undefined,
    async (phone) => {
      // A static catalog fixture deliberately uses the polling fallback.
      await phone.route("**/api/events", (route) =>
        route.fulfill({ json: { unsupported: true } }),
      );
      await phone.route("**/api/catalog/trending", (route) =>
        route.fulfill({ json: { results: [summary] } }),
      );
      await phone.route("**/api/catalog/search?**", (route) => {
        searches++;
        return searches === 1
          ? route.fulfill({
              status: 503,
              json: { error: "catalog-unavailable" },
            })
          : route.fulfill({ json: { results: [summary] } });
      });
    },
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  const query = phone.getByLabel("Search the TV catalog");
  await query.fill("alien");
  await expect(
    phone.getByText("The catalog is unavailable right now.", { exact: true }),
  ).toBeVisible();
  const retry = phone.getByRole("button", { name: "Try again", exact: true });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(phone.getByRole("button", { name: /^Alien/ })).toBeVisible();
  await expect(query).toHaveValue("alien");
  expect(searches).toBe(2);
  await expect(
    phone.getByRole("region", { name: "Browse the TV catalog" }),
  ).toBeFocused();
  await query.fill("a");
  await expect(
    phone.getByText(
      "Enter at least 2 characters to search. Trending titles are shown below.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    phone.getByRole("heading", { name: "Trending now", exact: true }),
  ).toBeVisible();
  await context.close();
});

test("catalog details restore the selected result and scroll position", async ({
  browser,
}) => {
  const titles = Array.from({ length: 14 }, (_, i) => ({
    id: i + 1,
    type: "movie",
    title: `Movie ${i + 1}`,
    year: 2024,
  }));
  const { phone, context } = await openMockPhone(
    browser,
    appState(),
    undefined,
    async (phone) => {
      await phone.route("**/api/events", (route) =>
        route.fulfill({ json: { unsupported: true } }),
      );
      await phone.route("**/api/catalog/trending", (route) =>
        route.fulfill({ json: { results: titles } }),
      );
      await phone.route("**/api/catalog/title?**", (route) =>
        route.fulfill({
          json: {
            summary: titles[11],
            overview: "A story for the TV.",
            progress: {},
          },
        }),
      );
    },
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  const result = phone.getByRole("button", { name: /Movie 12/ });
  await result.scrollIntoViewIfNeeded();
  const position = await phone.evaluate(() => window.scrollY);
  expect(position).toBeGreaterThan(300);
  for (let attempt = 0; attempt < 2; attempt++) {
    await result.click();
    await expect(
      phone.getByRole("heading", { name: "Movie 12", exact: true }),
    ).toBeFocused();
    expect(await phone.evaluate(() => window.scrollY)).toBe(0);
    await phone
      .getByRole("button", { name: "Back to results", exact: true })
      .click();
    await expect(result).toBeFocused();
    expect(await phone.evaluate(() => window.scrollY)).toBeCloseTo(position, 0);
  }
  await context.close();
});

test("title and season failures retry locally without losing the chosen season", async ({
  browser,
}) => {
  let detailLoads = 0,
    seasonLoads = 0;
  const summary = { id: 42, type: "tv", title: "A Series", year: 2024 };
  const { phone, context } = await openMockPhone(
    browser,
    appState(),
    undefined,
    async (phone) => {
      await phone.route("**/api/events", (route) =>
        route.fulfill({ json: { unsupported: true } }),
      );
      await phone.route("**/api/catalog/trending", (route) =>
        route.fulfill({ json: { results: [summary] } }),
      );
      await phone.route("**/api/catalog/title?**", (route) => {
        detailLoads++;
        return detailLoads === 1
          ? route.fulfill({ status: 503, json: {} })
          : route.fulfill({
              json: {
                summary,
                seasons: [{ number: 2, name: "Season 2", episodeCount: 1 }],
                progress: { "tv:42:2:1": { watched: false, updatedAt: 1 } },
              },
            });
      });
      await phone.route("**/api/catalog/season?**", (route) => {
        expect(new URL(route.request().url()).searchParams.get("season")).toBe(
          "2",
        );
        seasonLoads++;
        return seasonLoads === 1
          ? route.fulfill({ status: 503, json: {} })
          : route.fulfill({
              json: {
                episodes: [
                  { season: 2, number: 1, title: "Return", runtime: 50 },
                ],
              },
            });
      });
    },
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /A Series/ }).click();
  const retryDetails = phone.getByRole("button", {
    name: "Retry title details",
    exact: true,
  });
  await expect(retryDetails).toBeVisible();
  await retryDetails.click();
  const retryEpisodes = phone.getByRole("button", {
    name: "Retry episodes",
    exact: true,
  });
  await expect(retryEpisodes).toBeVisible();
  await expect(phone.getByLabel("Season", { exact: true })).toHaveValue("2");
  await retryEpisodes.click();
  await expect(
    phone.getByRole("button", { name: "E1 · Return", exact: true }),
  ).toBeVisible();
  await expect(phone.getByLabel("Season", { exact: true })).toBeFocused();
  await expect(
    phone.getByRole("button", { name: "Continue S2E1", exact: true }),
  ).toBeEnabled();
  expect(detailLoads).toBe(2);
  expect(seasonLoads).toBe(2);
  await context.close();
});

test("long playback clocks and seek values have readable duration context", async ({
  browser,
}) => {
  const { phone, context } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 5400, duration: 9960, muted: false },
      nowPlaying: { type: "movie", title: "A Long Film", hasNext: false },
    }),
    undefined,
    async (phone) => {
      await phone.route("**/api/events", (route) =>
        route.fulfill({ json: { unsupported: true } }),
      );
    },
  );
  await expect(phone.locator("#seek-time")).toHaveText("1:30:00 / 2:46:00");
  await expect(
    phone.getByRole("slider", { name: "Playback position", exact: true }),
  ).toHaveAttribute(
    "aria-valuetext",
    "1 hour, 30 minutes of 2 hours, 46 minutes",
  );
  await expect(
    phone.getByRole("progressbar", { name: "Playback progress", exact: true }),
  ).toHaveAttribute(
    "aria-valuetext",
    "1 hour, 30 minutes of 2 hours, 46 minutes",
  );
  await context.close();
});

for (const scale of [1, 2]) {
  test(`long remembered phone names keep Forget inside the pairing dialog at ${scale}×`, async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    const name = "A".repeat(80);
    const { phone, context } = await connect(page, browser, false, name);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator('[data-focus="settings-largeText"]').click();
    await page
      .getByRole("button", { name: "Phone connected", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Connect your phone",
      exact: true,
    });
    const forget = dialog.getByRole("button", {
      name: `Forget ${name}`,
      exact: true,
    });
    await expect(forget).toBeVisible();
    const bounds = await dialog.boundingBox();
    const button = await forget.boundingBox();
    expect(button!.x + button!.width).toBeLessThanOrEqual(
      bounds!.x + bounds!.width,
    );
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await expect(dialog.locator(".phone-qr")).toHaveCount(1);
    if (!process.env.CI)
      await page.screenshot({
        path: `artifacts/tv-design-pass2/pairing-long-name-${scale}x.png`,
      });
    await forget.click();
    await expect(phone.getByLabel("Phone name")).toBeVisible();
    await context.close();
  });
}

test("switching to Remote preserves the Browse query and open title", async ({
  browser,
}) => {
  let searches = 0,
    detailLoads = 0;
  const summary = { id: 348, type: "movie", title: "Alien", year: 1979 };
  const { phone, context } = await openMockPhone(
    browser,
    appState(),
    undefined,
    async (phone) => {
      await phone.route("**/api/events", (route) =>
        route.fulfill({ json: { unsupported: true } }),
      );
      await phone.route("**/api/catalog/trending", (route) =>
        route.fulfill({ json: { results: [summary] } }),
      );
      await phone.route("**/api/catalog/search?**", (route) => {
        searches++;
        return route.fulfill({ json: { results: [summary] } });
      });
      await phone.route("**/api/catalog/title?**", (route) => {
        detailLoads++;
        return route.fulfill({
          json: { summary, overview: "A crew in space.", progress: {} },
        });
      });
    },
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByLabel("Search the TV catalog").fill("alien");
  await expect(
    phone.getByRole("heading", { name: "Search results", exact: true }),
  ).toBeVisible();
  await phone.getByRole("button", { name: /^Alien/ }).click();
  await expect(phone.getByText("A crew in space.")).toBeVisible();
  await phone.getByRole("button", { name: "Remote", exact: true }).click();
  await expect(phone.locator("#controls")).toBeVisible();
  await expect(
    phone.getByRole("heading", { name: "Alien", exact: true }),
  ).toBeHidden();
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await expect(
    phone.getByRole("heading", { name: "Alien", exact: true }),
  ).toBeVisible();
  await phone
    .getByRole("button", { name: "Back to results", exact: true })
    .click();
  await expect(phone.getByLabel("Search the TV catalog")).toHaveValue("alien");
  expect(searches).toBe(1);
  expect(detailLoads).toBe(1);
  await context.close();
});

test("the primary playback action follows TV state without losing focus", async ({
  browser,
}) => {
  const playback = { playing: true, time: 60, duration: 120, muted: false };
  const { phone, context, commands } = await openMockPhone(
    browser,
    appState({ playback }),
    undefined,
    async (phone) => {
      await phone.route("**/api/events", (route) =>
        route.fulfill({ json: { unsupported: true } }),
      );
    },
  );
  const pause = phone.getByRole("button", { name: "Pause", exact: true });
  const play = phone.getByRole("button", { name: "Play", exact: true });
  await expect(pause).toBeVisible();
  await expect(play).toHaveCount(0);
  await pause.click();
  await expect.poll(() => commands[commands.length - 1]?.type).toBe("pause");
  playback.playing = false;
  await expect(play).toBeVisible();
  await expect(play).toBeFocused();
  await expect(pause).toHaveCount(0);
  await play.click();
  await expect.poll(() => commands[commands.length - 1]?.type).toBe("play");
  playback.playing = true;
  await expect(pause).toBeFocused();
  await context.close();
});

test("phone library refreshes from the TV and casts the saved episode", async ({
  browser,
}) => {
  let saved = [movieSummary];
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState(),
    undefined,
    async (page) => {
      await catalogRoutes({ summary: movieSummary, progress: {} })(page);
      await page.route("**/api/catalog/library", (route) =>
        route.fulfill({
          json: {
            saved,
            continuing: [
              {
                ...showSummary,
                key: "tv:95396:2:3",
                season: 2,
                episode: 3,
                seconds: 120,
              },
            ],
          },
        }),
      );
    },
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: "My List", exact: true }).click();
  await expect(phone.getByRole("button", { name: /^Alien/ })).toBeVisible();
  await phone.getByRole("button", { name: "My List", exact: true }).click();
  await phone
    .getByRole("button", { name: "Play Alien on TV", exact: true })
    .click();
  await expect
    .poll(() => commands.find((command) => command.type === "cast"))
    .toMatchObject({ titleId: movieSummary.id, action: "play" });
  await expect(phone.getByText("Starting Alien on TV…")).toBeVisible();
  saved = [];
  await phone.getByRole("button", { name: "Refresh library" }).click();
  await expect(phone.getByText("No titles in this collection")).toBeVisible();
  await phone
    .getByRole("button", { name: "Continue Watching", exact: true })
    .click();
  await phone.route(
    "**/api/command",
    (route) => route.fulfill({ status: 409, json: { error: "busy" } }),
    { times: 1 },
  );
  await phone
    .getByRole("button", { name: "Play Severance season 2 episode 3 on TV" })
    .click();
  await phone
    .getByRole("button", { name: "Continue watching", exact: true })
    .click();
  await expect(
    phone.getByText("Could not start Severance. Try again."),
  ).toBeVisible();
  await phone
    .getByRole("button", { name: "Play Severance season 2 episode 3 on TV" })
    .click();
  await phone.getByRole("button", { name: "Start over", exact: true }).click();
  await expect
    .poll(
      () => commands.filter((command) => command.type === "cast").slice(-1)[0],
    )
    .toMatchObject({
      titleId: showSummary.id,
      season: 2,
      episode: 3,
      restart: true,
      action: "play",
    });
  await context.close();
});

for (const viewport of [
  { width: 390, height: 340 },
  { width: 844, height: 220 },
]) {
  test(`text entry stays before the remote and submits in ${viewport.width}x${viewport.height}`, async ({
    browser,
  }) => {
    const { context, phone, commands } = await openMockPhone(
      browser,
      appState({
        fields: [
          {
            id: "search",
            label: "Search with a long field description",
            type: "text",
          },
          { id: "url", label: "URL", type: "url" },
        ],
      }),
    );
    await phone.setViewportSize(viewport);
    await phone.emulateMedia({ reducedMotion: "reduce" });
    const input = phone.getByLabel("Text to send");
    const submit = phone.getByRole("button", { name: "Submit", exact: true });
    await input.fill("a long search title to send to the TV");
    await input.scrollIntoViewIfNeeded();
    const fieldBox = await input.boundingBox();
    const submitBox = await submit.boundingBox();
    expect(fieldBox).not.toBeNull();
    expect(submitBox).not.toBeNull();
    expect(Math.abs(fieldBox!.y - submitBox!.y)).toBeLessThan(12);
    expect(submitBox!.y + submitBox!.height).toBeLessThanOrEqual(
      viewport.height,
    );
    expect(
      await phone
        .locator("#text-controls")
        .evaluate((node) =>
          Boolean(
            node.compareDocumentPosition(
              document.querySelector(".navigation-controls")!,
            ) & Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        ),
    ).toBe(true);
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await submit.click();
    await expect
      .poll(() => commands.some((command) => command.type === "submit"))
      .toBe(true);
    await phone.getByRole("button", { name: "Next field" }).click();
    await expect(phone.locator("#field")).toHaveValue("url");
    await context.close();
  });
}

test("a refused TV control shows its error beside the volume buttons", async ({
  browser,
}) => {
  const { context, phone } = await openMockPhone(
    browser,
    appState({ device: { volume: null, canPowerOff: true } }),
  );
  await phone.route("**/api/command", (route) =>
    route.fulfill({
      status: 409,
      json: {
        error: "device",
        message: "Allow CineSphere Direct on the TV, then retry.",
      },
    }),
  );
  await phone.getByRole("button", { name: "Volume up" }).click();
  await expect(
    phone
      .getByRole("status")
      .filter({ hasText: "Allow CineSphere Direct on the TV, then retry." }),
  ).toBeVisible();
  await context.close();
});

test("observed provider progress offers Continue or Start over from the phone", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({ mode: "provider" }),
    undefined,
    async (page) => {
      await catalogRoutes({ summary: movieSummary, progress: {} })(page);
      await page.route("**/api/catalog/library", (route) =>
        route.fulfill({
          json: {
            saved: [],
            continuing: [
              {
                ...movieSummary,
                key: `movie:${movieSummary.id}`,
                seconds: 125,
                duration: 7200,
                provider: "vidsrc",
                positionKnown: true,
              },
            ],
          },
        }),
      );
    },
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone
    .getByRole("button", { name: "Continue Watching", exact: true })
    .click();
  await phone
    .getByRole("button", { name: "Play Alien on TV", exact: true })
    .click();
  await expect(
    phone.getByRole("group", { name: "Continue watching", exact: true }),
  ).toContainText("2:05");
  await phone.getByRole("button", { name: "Start over", exact: true }).click();
  await expect
    .poll(() => commands.find((command) => command.type === "cast"))
    .toMatchObject({ titleId: movieSummary.id, restart: true });
  await context.close();
});

test("phone following updates the TV owned library", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  const show = { type: "tv", id: 100088, title: "The Last of Us", year: 2023 };
  await phone.route("**/api/catalog/trending", (route) =>
    route.fulfill({ json: { results: [show] } }),
  );
  await phone.route("**/api/catalog/title**", async (route) => {
    const following = await page.evaluate(async () => {
      const req = indexedDB.open("cinesphere");
      return new Promise<boolean>((resolve) => {
        req.onsuccess = () => {
          const db = req.result;
          const read = db
            .transaction("settings")
            .objectStore("settings")
            .get("show-follow:100088");
          read.onsuccess = () => {
            resolve(read.result?.following === true);
            db.close();
          };
        };
      });
    });
    await route.fulfill({
      json: { summary: show, seasons: [], progress: {}, following },
    });
  });
  await phone.route("**/api/catalog/season**", (route) =>
    route.fulfill({ json: { episodes: [] } }),
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /The Last of Us/ }).click();
  await phone.getByRole("button", { name: "Follow show", exact: true }).click();
  await expect(
    phone.getByRole("button", { name: "Unfollow show", exact: true }),
  ).toBeVisible();
  const record = await page.evaluate(
    () =>
      new Promise<{ following: boolean; remindersEnabled: boolean }>(
        (resolve) => {
          const req = indexedDB.open("cinesphere");
          req.onsuccess = () => {
            const db = req.result;
            const read = db
              .transaction("settings")
              .objectStore("settings")
              .get("show-follow:100088");
            read.onsuccess = () => {
              resolve(read.result);
              db.close();
            };
          };
        },
      ),
  );
  expect(record).toMatchObject({ following: true, remindersEnabled: true });
  await phone
    .getByRole("button", { name: "Unfollow show", exact: true })
    .click();
  await expect(
    phone.getByRole("button", { name: "Follow show", exact: true }),
  ).toBeVisible();
  await context.close();
});

test("phone watched controls update durable TV episode history", async ({
  page,
  browser,
}) => {
  const { phone, context } = await connect(page, browser);
  const show = { type: "tv", id: 100088, title: "The Last of Us" };
  await phone.route("**/api/catalog/trending", (route) =>
    route.fulfill({ json: { results: [show] } }),
  );
  await phone.route("**/api/catalog/title**", async (route) => {
    const watched = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const req = indexedDB.open("cinesphere");
          req.onsuccess = () => {
            const db = req.result;
            const record = db
              .transaction("settings")
              .objectStore("settings")
              .get("episode-history:tv:100088:1:1");
            record.onsuccess = () => {
              resolve(record.result?.watched === true);
              db.close();
            };
          };
        }),
    );
    await route.fulfill({
      json: {
        summary: show,
        seasons: [{ number: 1, name: "Season 1", episodeCount: 1 }],
        progress: watched
          ? { "tv:100088:1:1": { watched: true, updatedAt: 1 } }
          : {},
      },
    });
  });
  await phone.route("**/api/catalog/season**", (route) =>
    route.fulfill({
      json: {
        episodes: [
          { season: 1, number: 1, title: "Episode 1", airDate: "2023-01-01" },
        ],
      },
    }),
  );
  await phone.getByRole("button", { name: "Browse", exact: true }).click();
  await phone.getByRole("button", { name: /The Last of Us/ }).click();
  await phone
    .getByRole("button", { name: "Mark episode watched", exact: true })
    .click();
  await expect(phone.locator(".episode .watched")).toHaveText("Watched");
  await phone.locator(".episode").first().click();
  await phone
    .getByRole("button", { name: "Mark episode unwatched", exact: true })
    .click();
  await expect(phone.locator(".episode .watched")).toHaveCount(0);
  await context.close();
});
