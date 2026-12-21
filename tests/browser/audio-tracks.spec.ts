import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
const token = "a".repeat(32);
for (const transport of ["dash", "hls"] as const) {
  test(`${transport} exposes real audio languages and switches through the remote without losing position`, async ({
    page,
  }) => {
    await asDirectHost(page);
    const launches: string[] = [];
    await page.route("**/tv/provider", (route) => {
      launches.push(route.request().postDataJSON().url);
      return route.fulfill({ json: { accepted: true } });
    });
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/commands", (route) =>
      route.fulfill({ json: { commands: [], paired: false } }),
    );
    const prefix = `http://127.0.0.1:9376/tv/${transport === "dash" ? "stream" : "vidy"}/${token}/`;
    const requested: string[] = [];
    await page.route(`${prefix}**`, async (route) => {
      const name = new URL(route.request().url()).pathname.split("/").pop()!;
      requested.push(name);
      const file =
        name === "manifest.m3u8"
          ? "master.m3u8"
          : name === "alternate.m3u8"
            ? "media_0.m3u8"
            : name;
      let body: string | Buffer = await readFile(
        `tests/fixtures/multi-audio/${file}`,
      );
      // Expose an alternate representation backed by the same small media fixture.
      if (file === "master.m3u8") {
        body =
          body.toString() +
          '#EXT-X-STREAM-INF:BANDWIDTH=64000,RESOLUTION=214x120,CODECS="avc1.64000a,mp4a.40.2",AUDIO="group_A1"\nalternate.m3u8\n';
      }
      if (file === "manifest.mpd") {
        body = body.toString().replace(
          /<Representation id="0"[\s\S]*?<\/Representation>/,
          (video) =>
            video +
            video
              .replace('id="0"', 'id="alternate"')
              .replace('height="90"', 'height="120"')
              .replace('bandwidth="6175"', 'bandwidth="12000"')
              .replace(/\$RepresentationID\$/g, "0"),
        );
      }
      await route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        contentType: name.endsWith("mpd")
          ? "application/dash+xml"
          : name.endsWith("m3u8")
            ? "application/vnd.apple.mpegurl"
            : "video/mp4",
        body,
      });
    });
    await page.addInitScript(
      ({ transport, prefix }) => {
        Object.assign(window, {
          cinesphereDirect: {
            postMessage(text: string) {
              if (JSON.parse(text).kind !== "stream-claim") return;
              window.dispatchEvent(
                new CustomEvent("cinesphere-stream", {
                  detail:
                    transport === "dash"
                      ? {
                          launchId: "audio",
                          provider: "vidlink",
                          transport: "dash",
                          dash: {
                            url: prefix + "manifest.mpd",
                            codecs: ["avc1.64000a"],
                          },
                        }
                      : {
                          launchId: "audio",
                          provider: "vidy",
                          transport: "hls-fmp4",
                          hls: { url: prefix + "manifest.m3u8" },
                        },
                }),
              );
            },
          },
        });
      },
      { transport, prefix },
    );
    await page.goto("/");
    await page.evaluate((transport) => {
      const media = {
        id: 693134,
        type: "movie",
        title: "Two audio tracks",
        overview: "",
        year: "2024",
        genres: [],
        poster: null,
        backdrop: null,
      };
      sessionStorage.setItem(
        "cinesphere-stream-target",
        JSON.stringify({
          media,
          launchId: "audio",
          provider: transport === "dash" ? "vidlink" : "vidy",
          at: Date.now(),
          restart: false,
        }),
      );
      sessionStorage.setItem(
        "cinesphere-player-return",
        JSON.stringify({ media }),
      );
    }, transport);
    await page.goto("/?playerReturn=1&streamReturn=1");
    const audio = page.getByRole("button", { name: /^Audio,/ });
    await expect(audio).toBeVisible();
    await expect
      .poll(() =>
        page.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth),
      )
      .toBe(160);
    await page.locator("video").evaluate((v: HTMLVideoElement) => {
      v.pause();
      v.currentTime = 3;
    });
    await expect(
      page.getByRole("button", { name: "Play", exact: true }),
    ).toBeVisible();
    await page.getByRole("slider", { name: "Playback position" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('[data-focus="player-subtitles"]')).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(audio).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Audio" });
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: `artifacts/audio-${transport}.png` });
    await expect(
      dialog.getByRole("button", { name: /English/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowDown");
    await expect(
      dialog.getByRole("button", { name: /Hungarian/ }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(audio).toBeFocused();
    await expect(audio).toHaveAccessibleName(/Audio, Hungarian/);
    expect(
      await page.locator("video").evaluate((v: HTMLVideoElement) => v.paused),
    ).toBe(true);
    expect(
      await page
        .locator("video")
        .evaluate((v: HTMLVideoElement) => v.currentTime),
    ).toBeCloseTo(3, 0);
    await page.locator('[data-focus="player-toggle"]').click();
    await expect
      .poll(() =>
        page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
      )
      .toBeGreaterThan(3.2);
    await expect
      .poll(() => requested.some((name) => name.startsWith("chunk-stream2")))
      .toBe(true);
    await audio.click();
    await expect(
      dialog.getByRole("button", { name: /Hungarian/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(audio).toBeFocused();
    await expect(
      page.getByRole("dialog", { name: "Playback interrupted" }),
    ).toHaveCount(0);
    const manifestsBefore = requested.filter((name) =>
      /manifest\.(mpd|m3u8)$/.test(name),
    ).length;
    await audio.click();
    await page.locator("video").dispatchEvent("error");
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect
      .poll(
        () =>
          requested.filter((name) => /manifest\.(mpd|m3u8)$/.test(name)).length,
      )
      .toBeGreaterThan(manifestsBefore);
    await expect(audio).toHaveAccessibleName(/Audio, English/);
    if (transport === "dash")
      expect(
        await page.evaluate(() =>
          localStorage.getItem("dashjs_audio_settings"),
        ),
      ).toBeNull();
    await expect(
      page.getByRole("dialog", { name: "Playback interrupted" }),
    ).toHaveCount(0);
    const optionsButton = page.getByRole("button", {
      name: "Playback options",
      exact: true,
    });
    const options = page.getByRole("region", { name: "Playback options" });
    // Wait for the retry's resume seek to settle before moving elsewhere; an
    // unconfirmed resume target is re-applied and would overwrite this seek.
    await expect
      .poll(() =>
        page
          .locator("video")
          .evaluate(
            (video: HTMLVideoElement) =>
              !video.seeking && video.currentTime > 3.4,
          ),
      )
      .toBe(true);
    await page.locator("video").evaluate(async (video: HTMLVideoElement) => {
      video.pause();
      if (video.currentTime === 4.5) return;
      const seeked = new Promise((resolve) =>
        video.addEventListener("seeked", resolve, { once: true }),
      );
      video.currentTime = 4.5;
      await seeked;
    });
    await optionsButton.click();
    await expect(
      options.getByText(
        `Current provider · ${transport === "dash" ? "VidLink" : "Vidy"}`,
      ),
    ).toBeVisible();
    await expect(
      options.getByRole("button", {
        name: transport === "dash" ? "VidLink" : "Vidy",
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(options.getByRole("button", { name: "Auto" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(options.getByRole("status")).toHaveText(
      /Auto · playing at \d+p/,
    );
    await options.getByRole("button", { name: "120p" }).click();
    await expect(options.getByRole("status")).toHaveText(
      /120p selected · playing at \d+p/,
    );
    await expect(options.getByRole("button", { name: "120p" })).toBeFocused();
    expect(
      await page
        .locator("video")
        .evaluate((video: HTMLVideoElement) => video.currentTime),
    ).toBeCloseTo(4.5, 1);
    expect(launches).toEqual([]);

    await expect(options.getByRole("button", { name: "120p" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await options.getByRole("button", { name: "Auto" }).click();
    await expect(options.getByRole("button", { name: "Auto" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.locator("video").evaluate((video) => {
      Object.defineProperty(video, "videoHeight", { value: 720 });
      video.dispatchEvent(new Event("resize"));
    });
    await expect(options.getByRole("status")).toHaveText(
      "Auto · playing at 720p",
    );
    await page.keyboard.press("Escape");
    await expect(optionsButton).toBeFocused();
    await optionsButton.click();
    await options.getByRole("button", { name: "VidSrc", exact: true }).click();
    await expect
      .poll(() => launches[0])
      .toBe(
        "https://vidsrc.buzz/embed/movie/693134?autoplay=true&startAt=4&nativeStream=1",
      );
  });
}

test("native audio API switches enabled tracks and safely closes a removed-track picker", async ({
  page,
}) => {
  const bytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/audio.mp4", (route) =>
    route.fulfill({
      contentType: "video/mp4",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: bytes,
    }),
  );
  // Chromium lacks audioTracks; exercise the optional platform adapter contract.
  await page.route("https://media.test/audio.vtt", (route) =>
    route.fulfill({
      contentType: "text/vtt",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nAudio navigation\n\n",
    }),
  );
  await page.addInitScript(() => {
    const list = Object.assign(new EventTarget(), {
      length: 2,
      0: {
        id: "en",
        language: "en",
        label: "English",
        kind: "main",
        enabled: true,
      },
      1: {
        id: "hu",
        language: "hu",
        label: "Hungarian",
        kind: "main",
        enabled: false,
      },
    });
    Object.defineProperty(HTMLMediaElement.prototype, "audioTracks", {
      get: () => list,
    });
    Object.assign(window, { nativeAudioTracks: list });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('[data-focus="settings-provider-native"]').click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByLabel("Video URL", { exact: true })
    .fill("https://media.test/audio.mp4");
  await page.getByLabel(/Subtitle URL/).fill("https://media.test/audio.vtt");
  await page.locator('[data-focus="source-play"]').click();
  const audio = page.getByRole("button", { name: /^Audio,/ });
  await expect(audio).toHaveAccessibleName("Audio, English");
  await page.locator("video").evaluate((v: HTMLVideoElement) => {
    v.loop = true;
    v.pause();
  });
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  const captions = page.locator('[data-focus="player-subtitles"]');
  await page.getByRole("slider", { name: "Playback position" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(captions).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(audio).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(captions).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page
    .getByRole("dialog", { name: "Audio" })
    .getByRole("button", { name: "Hungarian", exact: true })
    .click();
  await expect(audio).toHaveAccessibleName("Audio, Hungarian");
  expect(
    await page.evaluate(() => {
      const tracks = (
        window as unknown as {
          nativeAudioTracks: {
            0: { enabled: boolean };
            1: { enabled: boolean };
          };
        }
      ).nativeAudioTracks;
      return [tracks[0].enabled, tracks[1].enabled];
    }),
  ).toEqual([false, true]);
  await audio.click();
  await page.evaluate(() => {
    const list = (
      window as unknown as {
        nativeAudioTracks: EventTarget & { length: number };
      }
    ).nativeAudioTracks;
    list.length = 1;
    list.dispatchEvent(new Event("removetrack"));
  });
  await expect(page.getByRole("dialog", { name: "Audio" })).toHaveCount(0);
  await expect(audio).toHaveCount(0);
  await expect(page.locator('[data-focus="player-toggle"]')).toBeFocused();
});
