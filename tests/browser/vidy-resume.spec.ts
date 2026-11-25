import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
import { catalog } from "../fixtures/catalog";

for (const scenario of [
  "resume",
  "restart",
  "unapplied-seek",
  "retry",
  "retry-restart",
  "blocked-seek",
  "metadata",
  "retry-near-end",
] as const) {
  const restart = scenario === "restart" || scenario === "retry-restart";
  test(`home Continue Watching ${scenario} Vidy after early startup samples`, async ({
    page,
  }) => {
    await asDirectHost(page);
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
    await page.route(`${prefix}**`, async (route) => {
      const name = new URL(route.request().url()).pathname.split("/").pop()!;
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
            (scenario === "retry-restart" &&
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
    await page.evaluate(
      (media) =>
        new Promise<void>((resolve) => {
          const request = indexedDB.open("cinesphere", 1);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("progress", "readwrite");
            tx.objectStore("progress").put(
              {
                key: "movie:693134",
                media,
                provider: "vidy",
                positionKnown: true,
                seconds: 8,
                duration: 12,
                updatedAt: Date.now(),
              },
              "movie:693134",
            );
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
      catalog.find((m) => m.id === 693134)!,
    );
    await page.reload();
    await page.locator('[data-focus="continue-movie:693134"]').click();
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
    if (scenario === "unapplied-seek") {
      await expect(page.locator("video")).toHaveAttribute(
        "data-dropped-resume-seek",
        "true",
      );
    }
    if (scenario === "blocked-seek") {
      await expect(
        page.getByText("The saved position could not be restored. Try again."),
      ).toBeVisible({ timeout: 15000 });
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
      await expect(
        page.getByText("The saved position could not be restored. Try again."),
      ).toHaveCount(0);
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
