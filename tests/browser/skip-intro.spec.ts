import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
const api = "https://api.theintrodb.org/v4/media**";
const markers = (episode = 1) => ({
  type: "tv",
  season: 1,
  episode,
  group_duration_ms: 1000000,
  intro: [{ start_ms: 30000, end_ms: 90000 }],
});
async function setTime(page: Page, time: number) {
  await page.locator("video").evaluate((v: HTMLVideoElement, time) => {
    v.currentTime = time;
    v.dispatchEvent(new Event("timeupdate"));
  }, time);
}
async function fakeDuration(page: Page) {
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.readyState),
    )
    .toBeGreaterThan(1);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.pause();
    let time = 0;
    Object.defineProperty(v, "duration", {
      configurable: true,
      get: () => 1000,
    });
    Object.defineProperty(v, "currentTime", {
      configurable: true,
      get: () => time,
      set: (value) => {
        time = value;
        v.dispatchEvent(new Event("timeupdate"));
      },
    });
    v.dispatchEvent(new Event("loadedmetadata"));
    v.pause();
    v.dispatchEvent(new Event("canplay"));
  });
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
}
test.beforeEach(async ({ page }) => {
  const bytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/*.mp4", (route) =>
    route.fulfill({
      contentType: "video/mp4",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: bytes,
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-native"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    for (const number of [1, 2])
      await storage.setSource({
        key: `tv:100088:1:${number}`,
        url: `https://media.test/intro-${number}.mp4`,
      });
  });
  await page.getByRole("button", { name: "TV Shows", exact: true }).click();
  await page
    .getByRole("button", { name: "Details for The Last of Us", exact: true })
    .click();
});
async function start(page: Page) {
  await page.locator('[data-focus="episode-1"]').click();
  await fakeDuration(page);
}
test("intro action uses the known range, supports the remote and preserves pause", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: markers() }));
  await start(page);
  const skip = page.getByRole("button", { name: "Skip intro", exact: true });
  await setTime(page, 29);
  await expect(skip).toBeVisible();
  await expect(skip).not.toBeFocused();
  await page.locator('[data-focus="player-forward"]').focus();
  await setTime(page, 30);
  await expect(skip).toBeVisible();
  await expect(skip).toBeFocused();
  await page.locator('[data-focus="player-forward"]').focus();
  await setTime(page, 31);
  await expect(page.locator('[data-focus="player-forward"]')).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(skip).toHaveCount(0);
  expect(
    await page
      .locator("video")
      .evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBe(90);
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
  ).toBe(true);
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
  await setTime(page, 40);
  await expect(skip).toBeVisible();
  await skip.focus();
  await setTime(page, 90);
  await expect(skip).toHaveCount(0);
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
});
test("the remote can dismiss the current intro prompt without seeking", async ({
  page,
}) => {
  const first = markers();
  await page.route(api, (route) =>
    route.fulfill({
      json: {
        ...first,
        intro: [...first.intro, { start_ms: 120000, end_ms: 150000 }],
      },
    }),
  );
  await start(page);
  const skip = page.getByRole("button", { name: "Skip intro", exact: true });
  const dismiss = page.getByRole("button", {
    name: "Dismiss Skip intro",
    exact: true,
  });
  await setTime(page, 29);
  await expect(skip).toBeVisible();
  await skip.focus();
  await page.keyboard.press("ArrowRight");
  await expect(dismiss).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(skip).toHaveCount(0);
  await expect(dismiss).toHaveCount(0);
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
  expect(
    await page
      .locator("video")
      .evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBe(29);
  await setTime(page, 30);
  await expect(skip).toHaveCount(0);
  await setTime(page, 90);
  await expect(skip).toBeVisible();
  await setTime(page, 40);
  await expect(skip).toHaveCount(0);
});
test("skip remains visible with idle chrome and keeps remote focus while selected", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: markers() }));
  await start(page);
  await setTime(page, 40);
  const skip = page.getByRole("button", { name: "Skip intro", exact: true });
  await expect(skip).toBeVisible();
  await page.clock.install();
  await page.locator('[data-focus="player-toggle"]').focus();
  await page.locator("video").dispatchEvent("playing");
  await page.clock.runFor(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await expect(skip).toBeVisible();
  await skip.focus();
  await page.clock.runFor(4100);
  await expect(skip).toBeFocused();
  await expect(page.locator(".player-top")).toBeVisible();
  await page.screenshot({ path: "artifacts/skip-intro-controls.png" });
});
test("unavailable markers do not interrupt playback or create skip actions", async ({
  page,
}) => {
  let calls = 0;
  await page.route(api, (route) => {
    calls++;
    return route.fulfill({ status: 503, json: {} });
  });
  await start(page);
  await setTime(page, 40);
  await expect(
    page.getByRole("button", { name: "Skip intro", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("video")).toBeVisible();
  const completedCalls = calls;
  await setTime(page, 50);
  await page.locator("video").dispatchEvent("timeupdate");
  expect(calls).toBe(completedCalls);
});
test("slow episode-one lookup never delays playback or leaks into episode two", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route(api, async (route) => {
    const query = new URL(route.request().url()).searchParams;
    if (
      query.get("episode") === "1" &&
      query.get("duration_ms") === "1000000"
    ) {
      waiting = true;
      await gate;
      await route.fulfill({ json: markers() }).catch(() => {});
    } else await route.fulfill({ json: {} });
  });
  await start(page);
  await expect.poll(() => waiting).toBe(true);
  await expect(page.locator("video")).toBeVisible();
  await page.getByRole("button", { name: "Next episode", exact: true }).click();
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/intro-2.mp4",
  );
  await fakeDuration(page);
  release();
  await setTime(page, 40);
  await expect(
    page.getByRole("button", { name: "Skip intro", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("revealing chrome does not move Skip intro away from the pointer", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: markers() }));
  await start(page);
  await setTime(page, 40);
  const skip = page.getByRole("button", { name: "Skip intro", exact: true });
  await expect(skip).toBeVisible();
  await page.clock.install();
  await page.locator('[data-focus="player-toggle"]').focus();
  await page.locator("video").dispatchEvent("playing");
  await page.clock.runFor(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  const hiddenPosition = (await skip.boundingBox())!;
  await page.mouse.move(
    hiddenPosition.x + hiddenPosition.width / 2,
    hiddenPosition.y + hiddenPosition.height / 2,
  );
  await expect(page.locator(".player-top")).toBeVisible();
  const shownPosition = (await skip.boundingBox())!;
  expect(shownPosition.y).toBe(hiddenPosition.y);
  await page.mouse.down();
  await page.mouse.up();
  await expect(skip).toHaveCount(0);
  expect(
    await page
      .locator("video")
      .evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBe(90);
});

const creditsMarkers = () => ({
  ...markers(),
  credits: [{ start_ms: 900000, end_ms: null }],
});
test("credits reveal Next episode, focus once and allow remote activation", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: creditsMarkers() }));
  await start(page);
  await page.clock.install();
  await setTime(page, 899);
  await page.locator('[data-focus="player-toggle"]').focus();
  await page.locator("video").dispatchEvent("playing");
  await page.clock.runFor(3100);
  const next = page.getByRole("button", { name: "Next episode", exact: true });
  await expect(next).toBeHidden();
  await setTime(page, 900);
  await expect(next).toBeVisible();
  await expect(next).toBeFocused();
  await page.clock.runFor(4100);
  await expect(next).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  const subtitles = page.locator('[data-focus="player-subtitles"]');
  await expect(subtitles).toBeFocused();
  await setTime(page, 910);
  await expect(subtitles).toBeFocused();
  await setTime(page, 899);
  await expect(next).toBeHidden();
  await setTime(page, 900);
  await page.clock.runFor(1);
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/intro-2.mp4",
  );
});
test("credits defer focus while subtitles are open and focus after closing", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: creditsMarkers() }));
  await start(page);
  await page.locator('[data-focus="player-subtitles"]').click();
  await expect(
    page.getByRole("region", { name: "Subtitles", exact: true }),
  ).toBeVisible();
  await setTime(page, 900);
  await expect(
    page.getByRole("region", { name: "Subtitles", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest("#subtitle-popup"),
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("region", { name: "Subtitles", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Next episode", exact: true }),
  ).toBeFocused();
});
test("missing credits never reveal idle controls or move focus", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: markers() }));
  await start(page);
  await page.clock.install();
  await page.locator("video").dispatchEvent("playing");
  await page.clock.runFor(3100);
  await setTime(page, 950);
  await expect(
    page.getByRole("button", { name: "Next episode", exact: true }),
  ).toBeHidden();
  await expect(page.locator('[data-focus="player-surface"]')).toBeFocused();
});

test("credits with no playable next episode leave idle controls hidden", async ({
  page,
}) => {
  // Episode three has no attached source and therefore no playable next action.
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSource({
      key: "tv:100088:1:3",
      url: "https://media.test/intro-3.mp4",
    });
  });
  await page.route(api, (route) =>
    route.fulfill({ json: { ...creditsMarkers(), episode: 3 } }),
  );
  await page.locator('[data-focus="episode-3"]').click();
  await fakeDuration(page);
  await page.clock.install();
  await page.locator("video").dispatchEvent("playing");
  await page.clock.runFor(3100);
  await setTime(page, 950);
  await expect(page.locator('[data-focus="player-next-episode"]')).toHaveCount(
    0,
  );
  await expect(page.locator('[data-focus="player-surface"]')).toBeFocused();
});
test("late credits markers focus Next episode while already in credits", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(api, async (route) => {
    if (
      new URL(route.request().url()).searchParams.get("duration_ms") ===
      "1000000"
    ) {
      await gate;
      await route.fulfill({ json: creditsMarkers() });
    } else await route.fulfill({ json: {} });
  });
  await start(page);
  await setTime(page, 950);
  const toggle = page.locator('[data-focus="player-toggle"]');
  await toggle.focus();
  await expect(toggle).toBeFocused();
  release();
  await expect(
    page.locator('[data-focus="player-next-episode"]'),
  ).toBeFocused();
});
test("buffering defers credits focus until recovery and errors keep modal focus", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: creditsMarkers() }));
  await start(page);
  const toggle = page.locator('[data-focus="player-toggle"]');
  await toggle.focus();
  await page.locator("video").dispatchEvent("waiting");
  await expect(page.getByRole("status")).toContainText("Buffering");
  await setTime(page, 950);
  await expect(toggle).toBeFocused();
  await page.locator("video").dispatchEvent("canplay");
  await expect(
    page.locator('[data-focus="player-next-episode"]'),
  ).toBeFocused();
  await setTime(page, 800);
  await page.locator("video").dispatchEvent("error");
  await expect(
    page.getByRole("dialog", { name: "Playback interrupted" }),
  ).toBeVisible();
  await setTime(page, 950);
  await expect(page.locator('[data-focus="player-retry"]')).toBeFocused();
});
test("Skip intro takes focus after a subtitle menu closes", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: markers() }));
  await start(page);
  await page.locator('[data-focus="player-subtitles"]').click();
  await setTime(page, 40);
  await expect(
    page.getByRole("region", { name: "Subtitles", exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-focus="player-skip-intro"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="player-skip-intro"]')).toBeFocused();
});

test("Skip intro is available before its start and skips directly to its end", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: markers() }));
  await start(page);
  await setTime(page, 10);
  const skip = page.getByRole("button", { name: "Skip intro", exact: true });
  await expect(skip).toBeVisible();
  await expect(skip).not.toBeFocused();
  await skip.focus();
  await page.keyboard.press("Enter");
  expect(
    await page
      .locator("video")
      .evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBe(90);
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
  ).toBe(true);
  await expect(skip).toHaveCount(0);
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
});
test("early Skip intro stays visible with idle controls and takes focus only at intro start", async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: markers() }));
  await start(page);
  await setTime(page, 10);
  const skip = page.getByRole("button", { name: "Skip intro", exact: true });
  await expect(skip).toBeVisible();
  await page.locator('[data-focus="player-toggle"]').focus();
  await page.clock.install();
  await page.locator("video").dispatchEvent("playing");
  await page.clock.runFor(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await expect(skip).toBeVisible();
  await expect(page.locator('[data-focus="player-surface"]')).toBeFocused();
  await setTime(page, 30);
  await page.clock.runFor(1);
  await expect(skip).toBeFocused();
  await expect(page.locator(".player-top")).toBeVisible();
});

test("the player episode picker preserves playback on Back and opens a nearby episode", async ({
  page,
}) => {
  await start(page);
  await setTime(page, 12);
  const episodes = page.getByRole("button", { name: "Episodes", exact: true });
  await episodes.focus();
  await page.keyboard.press("Enter");
  const picker = page.getByRole("dialog", { name: "Episodes" });
  await expect(
    picker.getByRole("button", { name: /Now playing/ }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(episodes).toBeFocused();
  await expect(page.locator("video")).toHaveJSProperty("currentTime", 12);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(picker.locator('[data-focus="player-episode-2"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/intro-2.mp4",
  );
});
