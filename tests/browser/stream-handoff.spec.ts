import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";

for (const matching of [true, false]) {
  test(`stream return ${matching ? "opens native controls and can fall back" : "rejects a different launch"}`, async ({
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
    const segments: string[] = [];
    await page.route("https://cdn.example.com/**", (route) => {
      segments.push(new URL(route.request().url()).pathname);
      return route.abort();
    });
    await page.addInitScript(
      ({ matching }) => {
        (
          window as unknown as {
            cinesphereDirect: { postMessage: (text: string) => void };
          }
        ).cinesphereDirect = {
          postMessage(text) {
            if (JSON.parse(text).kind !== "stream-claim") return;
            window.dispatchEvent(
              new CustomEvent("cinesphere-stream", {
                detail: {
                  launchId: matching ? "stream-1" : "wrong",
                  base: "https://vidsrc.buzz/_stream?id=1",
                  playlist:
                    "#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST",
                  variants: [
                    {
                      base: "https://vidsrc.buzz/_stream?id=hd",
                      playlist:
                        "#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nhttps://cdn.example.com/hd.ts\n#EXT-X-ENDLIST",
                      width: 1920,
                      height: 1080,
                      bandwidth: 4000000,
                      codecs: "avc1.640028,mp4a.40.2",
                    },
                  ],
                },
              }),
            );
          },
        };
      },
      { matching },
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
          launchId: "stream-1",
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
    await expect(page).not.toHaveURL(/streamReturn/);
    if (!matching) {
      await expect(page.locator("video")).toHaveCount(0);
      await expect(
        page.getByText("Stream handoff expired. Open the title again."),
      ).toBeVisible();
      return;
    }
    await expect(page.locator(".player-page")).toBeVisible();
    await expect(page.locator("video")).toHaveAttribute("src", /^blob:/);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect.poll(() => segments.includes("/hd.ts")).toBe(true);
    expect(segments).not.toContain("/1.ts");
    await expect(
      page.getByRole("dialog", { name: "Playback interrupted" }),
    ).toBeVisible();
    await page.locator('[data-focus="player-edit"]').click();
    await expect.poll(() => launches.length).toBe(1);
    expect(launches[0]).toContain("vidsrc.buzz/embed/movie/693134");
    expect(launches[0]).not.toContain("nativeStream");
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem("cinesphere-stream-target"),
      ),
    ).toBeNull();
  });
}

for (const provider of ["vidlink", "vidsrc"]) {
  test(`DASH return ${provider === "vidlink" ? "rejects unsupported video and retains VidLink fallback" : "rejects provider identity mismatch"}`, async ({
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
    await page.addInitScript(() => {
      Object.defineProperty(MediaSource, "isTypeSupported", {
        value: () => false,
      });
      (
        window as unknown as {
          cinesphereDirect: { postMessage: (text: string) => void };
        }
      ).cinesphereDirect = {
        postMessage(text) {
          const message = JSON.parse(text);
          const messages = JSON.parse(
            sessionStorage.getItem("native-test-messages") || "[]",
          );
          messages.push(message);
          sessionStorage.setItem(
            "native-test-messages",
            JSON.stringify(messages),
          );
          if (message.kind !== "stream-claim") return;
          window.dispatchEvent(
            new CustomEvent("cinesphere-stream", {
              detail: {
                launchId: "dash-1",
                transport: "dash",
                provider: "vidlink",
                dash: {
                  url: `http://127.0.0.1:9376/tv/stream/${"a".repeat(32)}/manifest.mpd`,
                  codecs: ["hev1.1.6.L90.90"],
                },
                subtitles: ["English"],
              },
            }),
          );
        },
      };
    });
    await page.goto("/");
    await page.evaluate((provider) => {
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
          provider,
          launchId: "dash-1",
          at: Date.now(),
          restart: false,
        }),
      );
      sessionStorage.setItem(
        "cinesphere-player-return",
        JSON.stringify({ media }),
      );
    }, provider);
    await page.goto("/?playerReturn=1&streamReturn=1");
    if (provider === "vidsrc") {
      await expect(page.locator("video")).toHaveCount(0);
      await expect(
        page.getByText("Stream provider does not match this launch."),
      ).toBeVisible();
      return;
    }
    await expect(
      page.getByRole("dialog", { name: "Playback interrupted" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "This TV cannot decode this stream's video. Open VidLink to continue.",
      ),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          JSON.parse(
            sessionStorage.getItem("native-test-messages") || "[]",
          ).filter(
            (m: { kind: string; state: string; errorCode?: string }) =>
              m.kind === "stream-telemetry" && m.state === "error",
          ),
        ),
      )
      .toContainEqual(
        expect.objectContaining({
          launchId: "dash-1",
          state: "error",
          errorCode: "unsupported-codec",
          width: 0,
          height: 0,
        }),
      );
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Playback interrupted" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        JSON.parse(
          sessionStorage.getItem("native-test-messages") || "[]",
        ).filter((m: { kind: string }) => m.kind === "stream-release"),
      ),
    ).toEqual([]);
    await page
      .getByRole("dialog", { name: "Playback interrupted" })
      .getByRole("button", { name: "Open VidLink", exact: true })
      .click();
    await expect
      .poll(() => launches)
      .toEqual(["https://vidlink.pro/movie/693134?autoplay=true"]);
    expect(
      await page.evaluate(() =>
        JSON.parse(sessionStorage.getItem("native-test-messages") || "[]"),
      ),
    ).toContainEqual({ kind: "stream-release", launchId: "dash-1" });
  });
}

test("bundled DASH engine requests relay fragments and exposes a sanitized retryable failure", async ({
  page,
}) => {
  await asDirectHost(page);
  const relay = `http://127.0.0.1:9376/tv/stream/${"b".repeat(32)}`;
  const requests: string[] = [];
  const authorizationHeaders: (string | undefined)[] = [];
  await page.route(`${relay}/**`, (route) => {
    const path = new URL(route.request().url()).pathname.split("/").pop()!;
    requests.push(path);
    authorizationHeaders.push(route.request().headers()["x-cinesphere-tv"]);
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (path === "manifest.mpd")
      return route.fulfill({
        contentType: "application/dash+xml",
        headers,
        body: `<?xml version="1.0"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT10S" minBufferTime="PT1S" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011">
<Period duration="PT10S"><AdaptationSet contentType="video" mimeType="video/mp4" segmentAlignment="true"><Representation id="video" bandwidth="100000" width="320" height="180" codecs="avc1.42E01E"><SegmentTemplate initialization="init.mp4" media="chunk-$Number$.m4s" duration="2" startNumber="1" timescale="1"/></Representation></AdaptationSet></Period></MPD>`,
      });
    return route.fulfill({
      status: 403,
      headers,
      body: "private upstream signed URL must never enter diagnostics",
    });
  });
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: false } }),
  );
  await page.addInitScript(
    ({ relay }) => {
      (
        window as unknown as {
          cinesphereDirect: { postMessage: (text: string) => void };
        }
      ).cinesphereDirect = {
        postMessage(text) {
          if (JSON.parse(text).kind !== "stream-claim") return;
          window.dispatchEvent(
            new CustomEvent("cinesphere-stream", {
              detail: {
                launchId: "dash-engine",
                transport: "dash",
                provider: "vidlink",
                dash: { url: relay + "/manifest.mpd", codecs: ["avc1.42E01E"] },
              },
            }),
          );
        },
      };
    },
    { relay },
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
        provider: "vidlink",
        launchId: "dash-engine",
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
  await expect.poll(() => requests.includes("init.mp4")).toBe(true);
  expect(authorizationHeaders.length).toBeGreaterThan(1);
  expect(authorizationHeaders.every((value) => value === "1")).toBe(true);
  await expect(page.locator("video")).toHaveAttribute("src", /^blob:/);
  const dialog = page.getByRole("dialog", { name: "Playback interrupted" });
  await expect(dialog).toBeVisible({ timeout: 20000 });
  await expect(dialog).toContainText(
    "This stream could not be played. Retry or open VidLink.",
  );
  await expect(dialog).not.toContainText("private upstream");
  const count = requests.filter((path) => path === "manifest.mpd").length;
  await dialog.getByRole("button", { name: "Try again", exact: true }).click();
  await expect
    .poll(() => requests.filter((path) => path === "manifest.mpd").length)
    .toBeGreaterThan(count);
});
