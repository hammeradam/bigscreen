import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
import { catalog, demoEpisodes } from "../fixtures/catalog";

const seekEpisode = "tv:100088:1:1";
async function savedEpisode(page: Page) {
  return page.evaluate(async (key) => {
    const path = "/src/lib/storage.ts";
    const { storage } = await import(path);
    const progress = (await storage.progress()).find(
      (entry: { key: string }) => entry.key === key,
    );
    const history = (await storage.episodeHistory()).find(
      (entry: { key: string }) => entry.key === key,
    );
    return { seconds: progress?.seconds, watched: history?.watched ?? false };
  }, seekEpisode);
}

for (const scenario of [
  "resume",
  "restart",
  "unapplied-seek",
  "retry",
  "retry-restart",
  "blocked-seek",
  "metadata",
  "retry-near-end",
  "stalled-seek-pause",
  "stalled-seek-back",
  "stalled-seek-periodic",
  "stalled-seek-retry",
  "completed-seek-pause",
] as const) {
  const stalled = scenario.startsWith("stalled-seek-");
  const postStartupSeek = stalled || scenario === "completed-seek-pause";
  const restart =
    scenario === "restart" || scenario === "retry-restart" || postStartupSeek;
  test(`home Continue Watching ${scenario} Vidy after early startup samples`, async ({
    page,
  }) => {
    await asDirectHost(page);
    if (scenario === "blocked-seek") await page.clock.install();
    const prefix = `http://127.0.0.1:9376/tv/vidy/${"a".repeat(32)}/`;
    const launches: string[] = [];
    await page.route("**/tv/provider", (r) => {
      launches.push(r.request().postDataJSON().url);
      return r.fulfill({ json: { accepted: true } });
    });
    await page.route("**/tv/status", (r) =>
      r.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/commands", (r) =>
      r.fulfill({ json: { commands: [], paired: false } }),
    );
    await page.route("**/tv/provider-progress", (r) => r.fulfill({ json: [] }));
    let holdLateFragments = stalled;
    await page.route(`${prefix}**`, async (route) => {
      const name = new URL(route.request().url()).pathname.split("/").pop()!;
      if (holdLateFragments && /0000[456]\.m4s$/.test(name)) return;
      await route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        contentType: name.endsWith("m3u8")
          ? "application/vnd.apple.mpegurl"
          : "video/mp4",
        body: await readFile(`tests/fixtures/resume-hls/${name}`),
      });
    });
    await page.addInitScript(
      ({ prefix, scenario }) => {
        if (scenario === "unapplied-seek" || scenario === "blocked-seek") {
          const descriptor = Object.getOwnPropertyDescriptor(
            HTMLMediaElement.prototype,
            "currentTime",
          )!;
          let dropped = false;
          Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
            ...descriptor,
            set(value: number) {
              // Model a media engine that accepts the assignment before its
              // seekable timeline is ready but keeps playback at zero.
              if (
                (!dropped || scenario === "blocked-seek") &&
                value >= 8 &&
                (this as HTMLVideoElement).dataset.allowResumeSeek !== "true"
              ) {
                dropped = true;
                (this as HTMLVideoElement).dataset.droppedResumeSeek = "true";
                return;
              }
              descriptor.set!.call(this, value);
            },
          });
        }
        // Model a zero-position sample after the HLS duration is known,
        // before loadedmetadata initializes the saved position.
        document.addEventListener(
          "durationchange",
          (event) => {
            const video = event.target;
            if (
              video instanceof HTMLVideoElement &&
              video.readyState === 0 &&
              Number.isFinite(video.duration) &&
              video.duration > 0
            ) {
              video.dataset.earlySamples = String(
                Number(video.dataset.earlySamples || 0) + 1,
              );
              video.dispatchEvent(new Event("timeupdate"));
            }
          },
          true,
        );
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          this.muted = true;
          if (
            scenario === "blocked-seek" ||
            ((scenario === "retry-restart" ||
              scenario === "stalled-seek-retry") &&
              Number((this as HTMLVideoElement).dataset.earlySamples) >= 2) ||
            (scenario === "retry-near-end" &&
              (this as HTMLVideoElement).dataset.retrySample === "true")
          )
            return Promise.resolve();
          return play.call(this);
        };
        Object.assign(window, {
          cinesphereDirect: {
            postMessage(text: string) {
              if (JSON.parse(text).kind !== "stream-claim") return;
              const saved = JSON.parse(
                sessionStorage.getItem("cinesphere-stream-target") || "null",
              );
              if (!saved) return;
              window.dispatchEvent(
                new CustomEvent("cinesphere-stream", {
                  detail: {
                    launchId: saved.launchId,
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
      { prefix, scenario },
    );
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    const key = postStartupSeek ? seekEpisode : "movie:693134";
    await page.evaluate(
      ({ key, media, episode }) =>
        new Promise<void>((resolve) => {
          const request = indexedDB.open("cinesphere", 1);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("progress", "readwrite");
            tx.objectStore("progress").put(
              {
                key,
                media,
                episode,
                provider: "vidy",
                positionKnown: true,
                seconds: 8,
                duration: 12,
                updatedAt: Date.now(),
              },
              key,
            );
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
      {
        key,
        media: catalog.find(
          (m) => m.id === (postStartupSeek ? 100088 : 693134),
        )!,
        episode: postStartupSeek ? demoEpisodes[0] : undefined,
      },
    );
    await page.reload();
    await page.locator(`[data-focus="continue-${key}"]`).click();
    await page
      .getByRole("button", {
        name: restart ? "Start over" : "Continue watching",
        exact: true,
      })
      .click();
    await expect.poll(() => launches.length).toBe(1);
    expect(new URL(launches[0]).searchParams.get("progress")).toBe(
      restart ? "0" : "8",
    );
    await page.goto("/?playerReturn=1&streamReturn=1");
    await expect(page.locator("video")).toHaveJSProperty("videoWidth", 160);
    expect(
      Number(await page.locator("video").getAttribute("data-early-samples")),
    ).toBeGreaterThanOrEqual(1);
    if (postStartupSeek) {
      const video = page.locator("video");
      const currentTime = () =>
        video.evaluate((v: HTMLVideoElement) => v.currentTime);
      await expect.poll(currentTime).toBeGreaterThan(0.5);
      if (scenario === "completed-seek-pause") {
        await video.evaluate(async (v: HTMLVideoElement) => {
          // A pause can arrive immediately after seeked without a timeupdate.
          const suppressSample = (event: Event) =>
            event.stopImmediatePropagation();
          v.addEventListener("timeupdate", suppressSample, true);
          const paused = new Promise<void>((resolve) =>
            v.addEventListener("pause", () => resolve(), { once: true }),
          );
          v.addEventListener("seeked", () => v.pause(), { once: true });
          v.currentTime = 4;
          await paused;
          v.removeEventListener("timeupdate", suppressSample, true);
        });
        await expect
          .poll(() => savedEpisode(page))
          .toEqual({ seconds: expect.closeTo(4, 1), watched: false });
        return;
      }

      const periodic = scenario === "stalled-seek-periodic";
      const now = Date.now();
      if (periodic) await page.clock.setFixedTime(now + 6000);
      const accepted = await video.evaluate((v: HTMLVideoElement) => {
        v.dispatchEvent(new Event("timeupdate"));
        const before = v.currentTime;
        v.currentTime = 11.85;
        return before;
      });
      await expect(video).toHaveJSProperty("seeking", true);
      if (scenario === "stalled-seek-pause") {
        // Chromium sends timeupdate before pause even while still seeking.
        await video.evaluate((v: HTMLVideoElement) => v.pause());
      } else {
        // Other engines can report the target before the pause or seeked.
        if (periodic) await page.clock.setFixedTime(now + 12000);
        await video.evaluate((v) => v.dispatchEvent(new Event("timeupdate")));
      }
      await expect(
        page.getByRole("slider", { name: "Playback position" }),
      ).toHaveAttribute("aria-valuenow", "12");

      if (scenario === "stalled-seek-retry") {
        await video.evaluate((v) => v.dispatchEvent(new Event("error")));
        holdLateFragments = false;
        await page
          .getByRole("button", { name: "Try again", exact: true })
          .click();
        await expect(video).toHaveAttribute("data-early-samples", "2");
        await expect.poll(currentTime).toBeCloseTo(accepted, 1);
        await expect(video).toHaveJSProperty("seeking", false);
        return;
      }
      if (scenario === "stalled-seek-back") {
        await page.keyboard.press("Escape");
        await expect(video).toHaveCount(0);
      }
      await expect
        .poll(() => savedEpisode(page))
        .toEqual({ seconds: expect.closeTo(accepted, 1), watched: false });
      return;
    }
    if (scenario === "unapplied-seek" || scenario === "blocked-seek") {
      await expect(page.locator("video")).toHaveAttribute(
        "data-dropped-resume-seek",
        "true",
      );
    }
    if (scenario === "blocked-seek") {
      const resumeError = page.getByText(
        "The saved position could not be restored. Try again.",
      );
      await expect(resumeError).toHaveCount(0);
      // Advance the ten-second deadline plus one resume check interval.
      await page.clock.fastForward(10_250);
      await expect(resumeError).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Try again", exact: true }),
      ).toBeVisible();
      const saved = await page.evaluate(async () => {
        const path = "/src/lib/storage.ts";
        const { storage } = await import(path);
        return (await storage.progress()).find(
          (p: { key: string }) => p.key === "movie:693134",
        )?.seconds;
      });
      expect(saved).toBe(8);
      await page.locator("video").evaluate((v: HTMLVideoElement) => {
        v.dataset.allowResumeSeek = "true";
      });
      await page
        .getByRole("button", { name: "Try again", exact: true })
        .click();
      await expect
        .poll(() =>
          page
            .locator("video")
            .evaluate((v: HTMLVideoElement) => v.currentTime),
        )
        .toBeGreaterThanOrEqual(8);
      await expect(resumeError).toHaveCount(0);
      return;
    }
    if (scenario === "metadata") {
      await page.locator("video").evaluate((v: HTMLVideoElement) => {
        v.pause();
        v.currentTime = 9;
        v.dispatchEvent(new Event("timeupdate"));
        v.dispatchEvent(new Event("loadedmetadata"));
      });
      expect(
        await page
          .locator("video")
          .evaluate((v: HTMLVideoElement) => v.currentTime),
      ).toBeGreaterThanOrEqual(9);
      return;
    }
    if (restart) {
      if (scenario === "retry-restart") {
        await expect
          .poll(() =>
            page
              .locator("video")
              .evaluate((v: HTMLVideoElement) => v.currentTime),
          )
          .toBeGreaterThanOrEqual(2);
        await page.locator("video").evaluate((v: HTMLVideoElement) => {
          v.pause();
          v.dispatchEvent(new Event("timeupdate"));
          v.dispatchEvent(new Event("error"));
        });
        await page
          .getByRole("button", { name: "Try again", exact: true })
          .click();
        await expect
          .poll(async () =>
            Number(
              await page.locator("video").getAttribute("data-early-samples"),
            ),
          )
          .toBeGreaterThanOrEqual(2);
        await expect
          .poll(() =>
            page
              .locator("video")
              .evaluate((v: HTMLVideoElement) => v.currentTime),
          )
          .toBeGreaterThanOrEqual(2);
        await page
          .locator("video")
          .evaluate((v: HTMLVideoElement) => v.pause());
        const seconds = await page.evaluate(async () => {
          const path = "/src/lib/storage.ts";
          const { storage } = await import(path);
          return (await storage.progress()).find(
            (p: { key: string }) => p.key === "movie:693134",
          )?.seconds;
        });
        expect(seconds).toBeGreaterThanOrEqual(2);
        return;
      }
      await page.locator("video").evaluate((v: HTMLVideoElement) => v.pause());
      expect(
        await page
          .locator("video")
          .evaluate((v: HTMLVideoElement) => v.currentTime),
      ).toBeLessThan(3);
    } else {
      await expect
        .poll(() =>
          page
            .locator("video")
            .evaluate((v: HTMLVideoElement) => v.currentTime),
        )
        .toBeGreaterThanOrEqual(8);
      await page.locator("video").evaluate((v: HTMLVideoElement) => v.pause());
      if (scenario === "retry" || scenario === "retry-near-end") {
        const retryTarget = await page
          .locator("video")
          .evaluate((v: HTMLVideoElement, nearEnd) => {
            if (nearEnd) {
              v.currentTime = v.duration - 0.2;
              v.dispatchEvent(new Event("timeupdate"));
            }
            return v.currentTime;
          }, scenario === "retry-near-end");
        await expect(page.locator("video")).toHaveJSProperty("seeking", false);
        await page.locator("video").evaluate((v: HTMLVideoElement) => {
          v.addEventListener("durationchange", () => {
            if (
              v.readyState === 0 &&
              Number.isFinite(v.duration) &&
              v.duration > 0
            ) {
              v.dispatchEvent(new Event("timeupdate"));
              v.dispatchEvent(new Event("pause"));
              v.dataset.retrySample = "true";
            }
          });
          v.dispatchEvent(new Event("error"));
        });
        await page
          .getByRole("button", { name: "Try again", exact: true })
          .click();
        await expect(page.locator("video")).toHaveAttribute(
          "data-retry-sample",
          "true",
        );
        await expect
          .poll(() =>
            page
              .locator("video")
              .evaluate((v: HTMLVideoElement) => v.currentTime),
          )
          .toBeGreaterThanOrEqual(8);
        await page
          .locator("video")
          .evaluate((v: HTMLVideoElement) => v.pause());
        if (scenario === "retry-near-end") {
          expect(
            await page
              .locator("video")
              .evaluate((v: HTMLVideoElement) => v.currentTime),
          ).toBeGreaterThanOrEqual(retryTarget - 0.1);
        }
      }
      await expect
        .poll(() =>
          page.evaluate(async () => {
            const path = "/src/lib/storage.ts";
            const { storage } = await import(path);
            return (await storage.progress()).find(
              (p: { key: string }) => p.key === "movie:693134",
            )?.seconds;
          }),
        )
        .toBeGreaterThanOrEqual(8);
    }
  });
}
