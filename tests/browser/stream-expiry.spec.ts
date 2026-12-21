import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
import { catalog } from "../fixtures/catalog";

const media = catalog.find((item) => item.id === 693134)!;
const relay = "http://127.0.0.1:9376/tv/";
const expiredToken = "a".repeat(32);
const renewedToken = "b".repeat(32);

for (const scenario of [
  "paused",
  "playing",
  "repeat",
  "rejected",
  "invalid",
  "capture-failed",
  "dash",
  "delayed",
] as const) {
  test(`Direct stream expiry recovery (${scenario})`, async ({ page }) => {
    await asDirectHost(page);
    const provider = scenario === "dash" ? "vidlink" : "vidy";
    const launches: { url: string; launchId: string }[] = [];
    let delivered: () => void = () => {};
    const launchDelivered = new Promise<void>((resolve) => {
      delivered = resolve;
    });
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/commands", (route) =>
      route.fulfill({ json: { commands: [], paired: false } }),
    );
    await page.route("**/tv/provider-progress", (route) =>
      route.fulfill({ json: [] }),
    );
    await page.route("**/tv/provider", async (route) => {
      launches.push(route.request().postDataJSON());
      try {
        if (scenario === "rejected" && launches.length === 1)
          return await route.fulfill({
            status: 409,
            json: { error: "Launch rejected" },
          });
        if (scenario === "delayed")
          await new Promise((resolve) => setTimeout(resolve, 500));
        return await route.fulfill({ json: { accepted: true } });
      } finally {
        if (scenario === "delayed") delivered();
      }
    });
    let expire: () => void = () => {};
    const expiry = new Promise<void>((resolve) => {
      expire = resolve;
    });
    await page.route(`${relay}**`, async (route) => {
      const [, , transport, token, name] = new URL(
        route.request().url(),
      ).pathname.split("/");
      if (!["vidy", "stream"].includes(transport)) return route.fallback();
      const headers = { "Access-Control-Allow-Origin": "*" };
      if (
        (token === renewedToken && scenario === "repeat") ||
        transport === "stream"
      )
        return route.fulfill({ status: 410, headers });
      if (token === expiredToken && name === "chunk-stream0-00005.m4s") {
        await expiry;
        return route.fulfill({ status: 410, headers });
      }
      return route.fulfill({
        headers,
        contentType: name.endsWith(".m3u8")
          ? "application/vnd.apple.mpegurl"
          : "video/mp4",
        body: await readFile(`tests/fixtures/resume-hls/${name}`),
      });
    });
    await page.addInitScript(
      ({ relay, expiredToken, renewedToken, provider, scenario }) => {
        if (scenario === "delayed") {
          const factory = indexedDB as unknown as {
            open: (name: string, version?: number) => IDBOpenDBRequest;
          };
          const realOpen = factory.open.bind(indexedDB);
          factory.open = (...args) => {
            const request = realOpen(...args);
            request.addEventListener("success", () => {
              const db = request.result;
              const transaction = db.transaction.bind(db);
              db.transaction = ((
                stores: string | string[],
                mode?: IDBTransactionMode,
                options?: IDBTransactionOptions,
              ) => {
                const tx = transaction(stores, mode, options);
                if (mode === "readwrite") {
                  let handler: ((event: Event) => void) | null = null;
                  Object.defineProperty(tx, "oncomplete", {
                    configurable: true,
                    get: () => handler,
                    set: (fn: (event: Event) => void) => {
                      handler = fn;
                      tx.addEventListener("complete", (event) => {
                        setTimeout(() => fn.call(tx, event), 300);
                      });
                    },
                  });
                }
                return tx;
              }) as typeof db.transaction;
            });
            return request;
          };
        }
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          this.muted = true;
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
              const token =
                saved.launchId === "initial" ? expiredToken : renewedToken;
              window.dispatchEvent(
                new CustomEvent("cinesphere-stream", {
                  detail: {
                    launchId: saved.launchId,
                    provider,
                    ...(scenario === "capture-failed" && token === renewedToken
                      ? { failed: true }
                      : provider === "vidlink"
                        ? {
                            transport: "dash",
                            dash: {
                              url: `${relay}stream/${token}/manifest.mpd`,
                              codecs: ["avc1.42E01E"],
                            },
                          }
                        : {
                            transport: "hls-fmp4",
                            hls: {
                              url:
                                scenario === "invalid" && token === renewedToken
                                  ? "broken-handoff"
                                  : `${relay}vidy/${token}/manifest.m3u8`,
                            },
                          }),
                  },
                }),
              );
            },
          },
        });
      },
      { relay, expiredToken, renewedToken, provider, scenario },
    );
    await page.goto("/");
    await page.evaluate(
      ({ media, provider }) => {
        sessionStorage.setItem(
          "cinesphere-stream-target",
          JSON.stringify({
            media,
            provider,
            launchId: "initial",
            at: Date.now(),
            restart: false,
          }),
        );
        sessionStorage.setItem(
          "cinesphere-player-return",
          JSON.stringify({ media }),
        );
      },
      { media, provider },
    );
    await page.goto("/?playerReturn=1&streamReturn=1");
    const video = page.locator("video");
    if (scenario !== "dash") {
      await expect(video).toHaveJSProperty("videoWidth", 160);
      await video.evaluate(async (element: HTMLVideoElement) => {
        element.currentTime = 4.25;
        await new Promise<void>((resolve) =>
          element.addEventListener("seeked", () => resolve(), { once: true }),
        );
        element.dispatchEvent(new Event("timeupdate"));
      });
      if (scenario === "paused") {
        await video.evaluate((element: HTMLVideoElement) => element.pause());
        await expect(video).toHaveJSProperty("paused", true);
        await video.evaluate((element: HTMLVideoElement) => element.play());
      }
      expire();
    }
    await expect.poll(() => launches.length).toBe(1);
    if (scenario === "delayed") {
      await launchDelivered;
      expect(launches).toHaveLength(1);
    }
    const opening = new URL(launches[0].url);
    expect(opening.pathname).toBe("/movie/693134");
    expect(opening.searchParams.get("nativeStream")).toBe("1");
    if (scenario === "dash") {
      expect(opening.searchParams.get("startAt")).toBe("0");
      return;
    }
    expect(opening.searchParams.get("progress")).toBe("4");

    const previousPosition = await page.evaluate(
      () =>
        JSON.parse(sessionStorage.getItem("cinesphere-stream-target") || "null")
          .resumeAt as number,
    );
    expect(previousPosition).toBeGreaterThanOrEqual(4.25);
    const picker = page.getByRole("dialog", { name: "Playback interrupted" });
    const chooseAlternative = async (count: number) => {
      await expect(picker).toBeVisible();
      expect(launches).toHaveLength(count);
      await picker.getByRole("button", { name: "VidSrc", exact: true }).click();
      await expect.poll(() => launches.length).toBe(count + 1);
      const alternate = new URL(launches[count].url);
      expect(alternate.hostname).toBe("vidsrc.buzz");
      expect(alternate.searchParams.get("nativeStream")).toBe("1");
      expect(alternate.searchParams.get("startAt")).toBe("4");
      await expect
        .poll(() =>
          page.evaluate(() =>
            JSON.parse(
              sessionStorage.getItem("cinesphere-stream-target") || "null",
            ),
          ),
        )
        .toMatchObject({ provider: "vidsrc", resumeAt: previousPosition });
    };
    if (scenario === "rejected") {
      await chooseAlternative(1);
      return;
    }

    await page.goto("/?playerReturn=1&streamReturn=1");
    if (scenario === "invalid" || scenario === "capture-failed") {
      await chooseAlternative(1);
      if (scenario === "capture-failed") {
        await page.goto("/?playerReturn=1&streamReturn=1");
        await expect(
          picker.getByRole("button", { name: "VidLink", exact: true }),
        ).toBeFocused();
        await expect(
          picker.getByRole("button", { name: "Vidy · Already tried" }),
        ).toBeEnabled();
        await expect(
          picker.getByRole("button", { name: "Try again" }),
        ).toBeEnabled();
      }
      return;
    }
    if (scenario === "repeat") {
      const dialog = page.getByRole("dialog", { name: "Playback interrupted" });
      await expect(dialog).toBeVisible();
      expect(launches).toHaveLength(1);
      await dialog.getByRole("button", { name: "Try again" }).click();
      await expect.poll(() => launches.length).toBe(2);
      expect(launches[1].launchId).not.toBe(launches[0].launchId);
      expect(new URL(launches[1].url).searchParams.get("nativeStream")).toBe(
        "1",
      );
      expect(new URL(launches[1].url).searchParams.get("progress")).toBe("4");
      await page.goto("/?playerReturn=1&streamReturn=1");
      await chooseAlternative(2);
      return;
    }

    await expect(video).toHaveJSProperty("videoWidth", 160);
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.currentTime),
      )
      .toBeGreaterThanOrEqual(4.25);
  });
}
