import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";

for (const transport of ["hls-fmp4", "hls"]) {
  for (const matching of [true, false]) {
    test(`Vidy ${transport} native return ${matching ? "loads an authorized relay and offers an alternate source" : "rejects a mismatched provider"}`, async ({
      page,
    }) => {
      await asDirectHost(page);
      const launches: string[] = [];
      const headers: string[] = [];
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
      await page.route("**/tv/vidy/**", (r) => {
        headers.push(r.request().headers()["x-cinesphere-tv"] || "");
        return r.fulfill({ status: 502, body: "" });
      });
      await page.addInitScript(
        ({ matching, transport }) => {
          const play = HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play = function () {
            this.muted = true;
            return play.call(this);
          };
          (
            window as unknown as {
              cinesphereDirect: { postMessage: (m: string) => void };
            }
          ).cinesphereDirect = {
            postMessage(text) {
              if (JSON.parse(text).kind === "stream-claim")
                window.dispatchEvent(
                  new CustomEvent("cinesphere-stream", {
                    detail: {
                      launchId: "vidy-1",
                      provider: matching ? "vidy" : "vidlink",
                      transport,
                      hls: {
                        url:
                          "http://127.0.0.1:9376/tv/vidy/" +
                          "a".repeat(32) +
                          "/manifest.m3u8",
                      },
                      subtitles: [],
                    },
                  }),
                );
            },
          };
        },
        { matching, transport },
      );
      await page.goto("/");
      await page.evaluate(() => {
        const media = {
          id: 693134,
          type: "movie",
          title: "Dune: Part Two",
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
            provider: "vidy",
            launchId: "vidy-1",
            at: Date.now(),
            restart: false,
          }),
        );
        sessionStorage.setItem(
          "cinesphere-player-return",
          JSON.stringify({ media }),
        );
      });
      await page.goto("/?playerReturn=1&streamReturn=1");
      if (!matching) {
        await expect(
          page.getByText("Stream provider does not match this launch."),
        ).toBeVisible();
        expect(headers).toHaveLength(0);
        return;
      }
      await expect(page.locator(".player-page")).toBeVisible();
      await expect.poll(() => headers.length).toBeGreaterThan(0);
      expect(headers.every((h) => h === "1")).toBe(true);
      await expect(
        page.getByRole("dialog", { name: "Playback interrupted" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "VidLink", exact: true }).click();
      await expect.poll(() => launches.length).toBe(1);
      expect(launches[0]).toContain("vidlink.pro/movie/693134");
      expect(new URL(launches[0]).searchParams.get("nativeStream")).toBe("1");
    });
  }
}
