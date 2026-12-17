import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  // Install before playback creates its idle timer, so advancing the clock
  // does not leave an earlier real timer running for three seconds.
  await page.clock.install();
  const bytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/clean.mp4", (route) => {
    const range = route
      .request()
      .headers()
      .range?.match(/bytes=(\d+)-(\d*)/);
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2]
      ? Math.min(Number(range[2]), bytes.length - 1)
      : bytes.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      contentType: "video/mp4",
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Accept-Ranges": "bytes",
        ...(range
          ? { "Content-Range": `bytes ${start}-${end}/${bytes.length}` }
          : {}),
      },
      body: bytes.subarray(start, end + 1),
    });
  });
  await page.goto("/");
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
    .fill("https://media.test/clean.mp4");
  await page.locator('[data-focus="source-play"]').click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => !v.paused),
    )
    .toBe(true);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.loop = true;
  });
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
});

for (const input of [
  { key: "AudioVolumeUp" },
  { key: "AudioVolumeDown" },
  { key: "AudioVolumeMute" },
  { keyCode: 447 },
  { keyCode: 448 },
  { keyCode: 449 },
  { volumeChange: true },
]) {
  test(`volume input ${JSON.stringify(input)} leaves playback controls hidden`, async ({
    page,
  }) => {
    await page.clock.fastForward(3100);
    await expect(page.locator(".player-top")).toBeHidden();
    await page.evaluate((input) => {
      if ("volumeChange" in input) {
        const video = document.querySelector("video")!;
        video.volume = 0.5;
        video.muted = !video.muted;
      } else {
        const event = new KeyboardEvent("keydown", {
          ...input,
          bubbles: true,
          cancelable: true,
        });
        document.dispatchEvent(event);
        if (event.defaultPrevented) throw new Error("Volume key was consumed");
      }
    }, input);
    await page.waitForTimeout(100);
    await expect(page.locator(".player-top")).toBeHidden({ timeout: 500 });
    await expect(page.locator('[data-focus="player-surface"]')).toBeFocused();
  });
}

test("idle controls hide; first OK reveals without pausing, then OK pauses", async ({
  page,
}) => {
  await page.clock.fastForward(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await expect(page.locator('[data-focus="player-surface"]')).toBeFocused();
  await page.screenshot({ path: "artifacts/cleaner-viewing.png" });
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
  ).toBe(false);
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
    )
    .toBe(true);
  await page.clock.fastForward(10000);
  await expect(page.locator(".player-top")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
});

test("arrows wake without navigation, media pause reveals controls, buffering and errors stay visible", async ({
  page,
}) => {
  await page.clock.fastForward(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
  await page.clock.fastForward(3100);
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 19 })),
  );
  await expect(page.locator(".player-top")).toBeVisible();
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 415 })),
  );
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => !v.paused),
    )
    .toBe(true);
  await page.locator("video").dispatchEvent("waiting");
  await page.clock.fastForward(10000);
  await expect(page.locator(".player-top")).toBeVisible();
  await page.locator("video").dispatchEvent("error");
  await expect(
    page.getByRole("dialog", { name: "Playback interrupted" }),
  ).toBeVisible();
  await expect(page.locator('[data-focus="player-retry"]')).toBeFocused();
  await page.clock.fastForward(10000);
  await expect(page.locator('[data-focus="player-retry"]')).toBeFocused();
});

test("the timeline is focusable and the remote seeks without leaving it", async ({
  page,
}) => {
  await page.locator("video").evaluate((v: HTMLVideoElement) => v.pause());
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  const before = await page
    .locator("video")
    .evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.locator('[data-focus="player-toggle"]').focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-focus="player-timeline"]')).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeGreaterThan(before + 1);
  await expect(page.locator('[data-focus="player-timeline"]')).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeLessThan(1);
  await expect(page.locator('[data-focus="player-timeline"]')).toBeFocused();
});

test("seek controls stay readable and secondary controls stay compact", async ({
  page,
}) => {
  for (const id of ["player-rewind", "player-forward"]) {
    const control = page.locator(`[data-focus="${id}"]`);
    await control.focus();
    const contrast = await control.evaluate((element) => {
      const style = getComputedStyle(element);
      const rgb = (color: string) => color.match(/[\d.]+/g)!.map(Number);
      const background = rgb(style.backgroundColor);
      const alpha = background[3] ?? 1;
      const light = (channels: number[]) =>
        channels.slice(0, 3).reduce((sum, channel, index) => {
          const value = channel / 255;
          return (
            sum +
            (value <= 0.04045
              ? value / 12.92
              : ((value + 0.055) / 1.055) ** 2.4) *
              [0.2126, 0.7152, 0.0722][index]
          );
        }, 0);
      // A dark film frame or letterbox must not erase the focused label.
      const bg = light(background.map((value) => value * alpha));
      const fg = light(rgb(style.color));
      return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
  await expect(
    page.getByRole("button", { name: /^(Mute|Unmute)$/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Next episode", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Audio,/ })).toHaveCount(0);
  const captions = page.locator('[data-focus="player-subtitles"]');
  await expect(captions).toHaveAccessibleName("Subtitles, off");
  await expect(captions).toHaveText("");
  const bounds = await captions.boundingBox();
  expect(bounds!.width).toBeGreaterThanOrEqual(44);
  expect(bounds!.width).toBeLessThanOrEqual(bounds!.height + 1);
  await page.screenshot({
    path: "artifacts/tv-design-pass3/native-controls.png",
  });
});

test("held seeking previews a cumulative target and commits only on release", async ({
  page,
}) => {
  await page.locator("video").evaluate((video: HTMLVideoElement) => {
    video.pause();
    let time = 100;
    Object.defineProperty(video, "duration", {
      configurable: true,
      get: () => 10000,
    });
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      get: () => time,
      set: (value) => {
        time = value;
        video.dispatchEvent(new Event("timeupdate"));
      },
    });
    video.dispatchEvent(new Event("loadedmetadata"));
    video.pause();
    video.currentTime = 100;
  });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const timeline = page.locator('[data-focus="player-timeline"]');
  const time = () =>
    page
      .locator("video")
      .evaluate((video: HTMLVideoElement) => video.currentTime);
  await timeline.focus();
  await page.keyboard.down("ArrowRight");
  expect(await time()).toBe(100);
  await expect(timeline).toHaveAttribute("aria-valuenow", "110");
  await page.clock.runFor(600);
  const firstFrame = Number(await timeline.getAttribute("aria-valuenow"));
  await page.clock.runFor(50);
  expect(Number(await timeline.getAttribute("aria-valuenow"))).toBeGreaterThan(
    firstFrame,
  );
  await page.clock.runFor(550);
  expect(await time()).toBe(100);
  expect(Number(await timeline.getAttribute("aria-valuenow"))).toBeGreaterThan(
    180,
  );
  await expect(page.locator(".player-time-bubble")).toContainText("+1:");
  await page.clock.runFor(2000);
  expect(Number(await timeline.getAttribute("aria-valuenow"))).toBeGreaterThan(
    750,
  );
  const heldTarget = Number(await timeline.getAttribute("aria-valuenow"));
  await page.keyboard.down("ArrowLeft");
  expect(await time()).toBe(100);
  expect(
    Math.abs(
      Number(await timeline.getAttribute("aria-valuenow")) - (heldTarget - 10),
    ),
  ).toBeLessThan(8);
  await page.keyboard.up("ArrowRight");
  await page.keyboard.up("ArrowLeft");
  const released = await time();
  await page.clock.runFor(1200);
  expect(await time()).toBe(released);
  await page.keyboard.press("ArrowRight");
  expect(await time()).toBe(released + 10);
  await page.locator('[data-focus="player-forward"]').focus();
  const beforeButton = await time();
  await page.keyboard.press("Enter");
  expect(await time()).toBe(beforeButton + 10);
  await page.keyboard.down("Enter");
  await page.clock.runFor(1200);
  await expect(page.locator(".player-time-bubble")).toContainText("+1:");
  await page.keyboard.up("Enter");
  const stopped = await time();
  await page.clock.runFor(800);
  expect(await time()).toBe(stopped);
});

test("the seek thumb stays at the committed target while the video catches up", async ({
  page,
}) => {
  const video = page.locator("video");
  await video.evaluate((v: HTMLVideoElement) => {
    v.pause();
    v.dataset.observedTime = "100";
    Object.defineProperties(v, {
      duration: { configurable: true, get: () => 10000 },
      currentTime: {
        configurable: true,
        get: () => Number(v.dataset.observedTime),
        set: (value: number) => {
          v.dataset.seekTarget = String(value);
        },
      },
      seeking: { configurable: true, get: () => v.dataset.seeking === "true" },
    });
    v.dispatchEvent(new Event("loadedmetadata"));
    v.dispatchEvent(new Event("timeupdate"));
  });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const timeline = page.getByRole("slider", { name: "Playback position" });
  const thumb = timeline.locator(".player-thumb");
  await timeline.focus();
  await page.keyboard.down("ArrowRight");
  await page.clock.runFor(1200);
  // The last animation frame may precede the release by one frame. Check the
  // preview's range here; the committed target below remains exact.
  await expect(timeline).toHaveAttribute("aria-valuenow", /^(185|186|187)$/);
  await video.evaluate((v) => {
    v.dataset.seeking = "true";
  });
  await page.keyboard.up("ArrowRight");
  const target = Number(await video.getAttribute("data-seek-target"));
  expect(target).toBeCloseTo(186.8);
  await expect(timeline).toHaveAttribute("aria-valuenow", "187");
  await expect(thumb).toHaveAttribute("style", "left: 1.868%;");
  await expect(timeline).not.toContainText("Release to seek");

  await video.evaluate((v) => v.dispatchEvent(new Event("timeupdate")));
  await page.clock.runFor(2000);
  await expect(timeline).toHaveAttribute("aria-valuenow", "187");
  await video.evaluate((v) => {
    v.dataset.observedTime = String(Number(v.dataset.seekTarget) + 1);
    v.dataset.seeking = "false";
    v.dispatchEvent(new Event("seeked"));
  });
  await expect(timeline).toHaveAttribute("aria-valuenow", "188");

  // If a seek never starts, return to the actual playback position.
  await page.keyboard.press("ArrowRight");
  await expect(timeline).toHaveAttribute("aria-valuenow", "198");
  await page.clock.runFor(1600);
  await expect(timeline).toHaveAttribute("aria-valuenow", "188");
});

test("dedicated media keys preview smoothly and commit once on release", async ({
  page,
}) => {
  await page.locator("video").evaluate((video: HTMLVideoElement) => {
    video.pause();
    let time = 100;
    Object.defineProperty(video, "duration", {
      configurable: true,
      get: () => 10000,
    });
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      get: () => time,
      set: (value) => {
        video.dataset.seekWrites = String(
          Number(video.dataset.seekWrites ?? 0) + 1,
        );
        time = value;
        video.dispatchEvent(new Event("timeupdate"));
      },
    });
    video.dispatchEvent(new Event("loadedmetadata"));
    video.pause();
    video.currentTime = 100;
  });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const timeline = page.locator('[data-focus="player-timeline"]');
  const time = () =>
    page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime);
  const mediaKey = (code: number, type: string, native = true) =>
    page.evaluate(
      ({ code, type, native }) => {
        const event = new KeyboardEvent(type, {
          keyCode: code,
          bubbles: true,
          cancelable: true,
        });
        if (native) Object.assign(event, { cinesphereHold: true });
        (document.activeElement || document).dispatchEvent(event);
      },
      { code, type, native },
    );
  await timeline.focus();
  await mediaKey(417, "keydown");
  expect(await time()).toBe(100);
  await expect(timeline).toHaveAttribute("aria-valuenow", "110");
  // Native repeats do not carry the browser repeat flag.
  await mediaKey(417, "keydown");
  await mediaKey(417, "keydown");
  await expect(timeline).toHaveAttribute("aria-valuenow", "110");
  await page.clock.runFor(1200);
  expect(Number(await timeline.getAttribute("aria-valuenow"))).toBeGreaterThan(
    180,
  );
  expect(await time()).toBe(100);
  await mediaKey(412, "keydown");
  expect(Number(await timeline.getAttribute("aria-valuenow"))).toBeCloseTo(
    177,
    0,
  );
  await mediaKey(417, "keyup");
  expect(await time()).toBe(100);
  await mediaKey(412, "keyup");
  expect(await time()).toBeCloseTo(176.8);
  await page.clock.runFor(800);
  expect(await time()).toBeCloseTo(176.8);
  // Phone-injected taps have no release event and must remain immediate.
  await mediaKey(417, "keydown", false);
  expect(await time()).toBeCloseTo(186.8);
  await mediaKey(412, "keydown", false);
  expect(await time()).toBeCloseTo(176.8);
  // Losing focus cancels the preview without seeking or leaving a timer.
  await mediaKey(417, "keydown");
  await page.locator('[data-focus="player-toggle"]').focus();
  await mediaKey(417, "keyup");
  await page.clock.runFor(800);
  expect(await time()).toBeCloseTo(176.8);
  // Suspend cancels without committing, and seeks stay within duration bounds.
  await mediaKey(417, "keydown");
  await page.evaluate(() => window.dispatchEvent(new Event("direct-suspend")));
  await mediaKey(417, "keyup");
  await page.clock.runFor(800);
  expect(await time()).toBeCloseTo(176.8);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.currentTime = 2;
  });
  await mediaKey(412, "keydown");
  await mediaKey(412, "keyup");
  expect(await time()).toBe(0);
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.currentTime = 9999;
  });
  await mediaKey(417, "keydown");
  await mediaKey(417, "keyup");
  expect(await time()).toBeCloseTo(9999.9);
  // A hardware seek wakes hidden chrome and keeps its preview alive while held.
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.currentTime = 100;
    v.dispatchEvent(new Event("playing"));
  });
  await page.clock.runFor(3100);
  await expect(page.locator(".player-top")).toBeHidden();
  await mediaKey(417, "keydown");
  await page.clock.runFor(4000);
  await expect(page.locator(".player-top")).toBeVisible();
  await expect(page.locator(".player-time-bubble")).toContainText(
    "Release to seek",
  );
  expect(await time()).toBe(100);
  await mediaKey(417, "keyup");
  expect(await time()).toBeGreaterThan(100);
  // A blocked main thread must not slow traversal or cause repeated media seeks.
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.currentTime = 100;
    v.dataset.seekWrites = "0";
  });
  await mediaKey(417, "keydown");
  await page.clock.fastForward(5400);
  expect(await time()).toBe(100);
  await expect(page.locator("video")).toHaveAttribute("data-seek-writes", "0");
  await mediaKey(417, "keyup");
  expect(await time()).toBeCloseTo(1990);
  await expect(page.locator("video")).toHaveAttribute("data-seek-writes", "1");
});

test("dedicated media keys safely ignore an unknown video duration", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.pause();
    // Metadata is not available during initial loading or source replacement.
    Object.defineProperty(v, "duration", {
      configurable: true,
      get: () => NaN,
    });
  });
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  const before = await page
    .locator("video")
    .evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.evaluate(() => {
    for (const code of [417, 412]) {
      for (const type of ["keydown", "keyup"]) {
        const event = new KeyboardEvent(type, {
          keyCode: code,
          bubbles: true,
          cancelable: true,
        });
        Object.assign(event, { cinesphereHold: true });
        document.activeElement!.dispatchEvent(event);
      }
    }
  });
  expect(errors).toEqual([]);
  expect(
    await page
      .locator("video")
      .evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBe(before);
});
