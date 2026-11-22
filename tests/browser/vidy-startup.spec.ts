import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
const token = "a".repeat(32);
for (const starts of [true, false]) {
  test(`Vidy zero-counter startup ${starts ? "survives the deadline after playing" : "still times out when only metadata loads"}`, async ({
    page,
  }) => {
    await asDirectHost(page);
    await page.route("**/tv/provider", (route) =>
      route.fulfill({ json: { accepted: true } }),
    );
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/commands", (route) =>
      route.fulfill({ json: { commands: [], paired: false } }),
    );
    const prefix = `http://127.0.0.1:9376/tv/vidy/${token}/`;
    await page.route(`${prefix}**`, async (route) => {
      const name = new URL(route.request().url()).pathname.split("/").pop()!;
      const file = name === "manifest.m3u8" ? "master.m3u8" : name;
      await route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        contentType: name.endsWith("mpd")
          ? "application/dash+xml"
          : name.endsWith("m3u8")
            ? "application/vnd.apple.mpegurl"
            : "video/mp4",
        body: await readFile(`tests/fixtures/multi-audio/${file}`),
      });
    });
    await page.addInitScript(
      ({ starts, prefix }) => {
        Object.defineProperty(
          HTMLVideoElement.prototype,
          "webkitDecodedFrameCount",
          { configurable: true, get: () => 0 },
        );
        HTMLVideoElement.prototype.getVideoPlaybackQuality = function () {
          return {
            totalVideoFrames: 0,
            droppedVideoFrames: 0,
            corruptedVideoFrames: 0,
            creationTime: 0,
          } as VideoPlaybackQuality;
        };
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          this.muted = true;
          return starts ? play.call(this) : Promise.resolve();
        };
        Object.assign(window, {
          cinesphereDirect: {
            postMessage(text: string) {
              if (JSON.parse(text).kind !== "stream-claim") return;
              window.dispatchEvent(
                new CustomEvent("cinesphere-stream", {
                  detail: {
                    launchId: "startup",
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
      { starts, prefix },
    );
    await page.goto("/");
    await page.evaluate(() => {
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
          launchId: "startup",
          provider: "vidy",
          at: Date.now(),
          restart: false,
        }),
      );
      sessionStorage.setItem(
        "cinesphere-player-return",
        JSON.stringify({ media }),
      );
    });
    await page.clock.install();
    await page.goto("/?playerReturn=1&streamReturn=1");

    await expect(page.locator("video")).toHaveJSProperty("videoWidth", 160);
    if (starts) {
      await expect
        .poll(() =>
          page
            .locator("video")
            .evaluate((v: HTMLVideoElement) => v.currentTime),
        )
        .toBeGreaterThan(0.1);
      await page.locator("video").evaluate((v: HTMLVideoElement) => v.pause());
    }
    await page.clock.fastForward(31000);
    const error = page.getByRole("dialog", { name: "Playback interrupted" });
    if (starts) await expect(error).toHaveCount(0);
    else await expect(error).toContainText("The stream did not start.");
  });
}
