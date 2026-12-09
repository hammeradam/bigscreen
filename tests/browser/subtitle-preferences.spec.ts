import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
const movie = {
  id: 693134,
  type: "movie",
  title: "Dune: Part Two",
  overview: "",
  year: "2024",
  genres: [],
  poster: null,
  backdrop: null,
};
test.beforeEach(async ({ page }) => {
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
  await page.route("https://segment.example.com/**", () => {});
  await page.addInitScript(() => {
    Object.assign(window, { subtitleClaims: [] });
    Object.assign(window, {
      cinesphereDirect: {
        postMessage(text: string) {
          const message = JSON.parse(text);
          if (message.kind === "stream-claim") {
            const target = JSON.parse(
              sessionStorage.getItem("cinesphere-stream-target") || "null",
            );
            if (!target) return;
            window.dispatchEvent(
              new CustomEvent("cinesphere-stream", {
                detail: {
                  launchId: target.launchId,
                  base: "https://vidsrc.buzz/_stream?id=1",
                  playlist:
                    "#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nhttps://segment.example.com/1.ts\n#EXT-X-ENDLIST",
                  subtitles: JSON.parse(
                    sessionStorage.getItem("test-subtitle-labels") ||
                      '["English","Português (BR)"]',
                  ),
                },
              }),
            );
          }
          if (message.kind === "subtitle-claim") {
            (
              window as unknown as { subtitleClaims: unknown[] }
            ).subtitleClaims.push(message);
            if (sessionStorage.getItem("test-subtitle-fail")) return;
            setTimeout(
              () =>
                window.dispatchEvent(
                  new CustomEvent("cinesphere-subtitle", {
                    detail: {
                      label: message.label,
                      text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nSaved subtitles\n\n",
                    },
                  }),
                ),
              0,
            );
          }
        },
      },
    });
  });
  await page.goto("/");
});
async function open(
  page: Page,
  {
    id = 693134,
    series = false,
    number = 1,
    labels = ["English", "Português (BR)"],
  } = {},
) {
  await page.evaluate(
    ({ id, series, number, labels, movie }) => {
      const media = { ...movie, id, type: series ? "tv" : "movie" };
      const episode = series
        ? {
            id: number,
            season: 1,
            number,
            title: `Episode ${number}`,
            overview: "",
            still: null,
          }
        : undefined;
      sessionStorage.setItem("test-subtitle-labels", JSON.stringify(labels));
      sessionStorage.setItem(
        "cinesphere-stream-target",
        JSON.stringify({
          media,
          episode,
          launchId: `prefs-${id}-${number}`,
          at: Date.now(),
          restart: false,
        }),
      );
      sessionStorage.setItem(
        "cinesphere-player-return",
        JSON.stringify({ media, episode }),
      );
    },
    { id, series, number, labels, movie },
  );
  await page.goto("/?playerReturn=1&streamReturn=1");
  await expect(page.locator('[data-focus="player-subtitles"]')).toBeEnabled();
}
async function choose(page: Page, label: string) {
  await page.locator('[data-focus="player-subtitles"]').click();
  await page
    .getByRole("region", { name: "Subtitles" })
    .getByRole("button", { name: label, exact: true })
    .click();
}
async function preference(page: Page, key: string) {
  return page.evaluate(async (key) => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    return storage.subtitlePreference(key);
  }, key);
}
test("restores a selected language after reload and remembers explicit Off", async ({
  page,
}) => {
  await open(page);
  await choose(page, "English");
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, English");
  await expect
    .poll(() => preference(page, "movie:693134"))
    .toEqual({ version: 1, enabled: true, label: "English" });
  await open(page);
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, English");
  await expect
    .poll(() =>
      page
        .locator("video track")
        .evaluate((track: HTMLTrackElement) => track.track.mode),
    )
    .toBe("showing");
  await choose(page, "Off");
  await expect
    .poll(() => preference(page, "movie:693134"))
    .toEqual({ version: 1, enabled: false, label: null });
  await open(page);
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, off");
  expect(
    await page.evaluate(
      () => (window as unknown as { subtitleClaims: unknown[] }).subtitleClaims,
    ),
  ).toEqual([]);
});
test("shares series preferences across episodes while isolating other titles and unavailable languages", async ({
  page,
}) => {
  await open(page, { id: 100088, series: true });
  await choose(page, "English");
  await expect
    .poll(() => preference(page, "tv:100088"))
    .toMatchObject({ enabled: true, label: "English" });
  await open(page, {
    id: 100088,
    series: true,
    number: 2,
    labels: ["en", "French"],
  });
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, en");
  await open(page, { id: 100088, series: true, number: 3, labels: ["French"] });
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, off");
  expect(await preference(page, "tv:100088")).toMatchObject({
    label: "English",
  });
  await open(page);
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, off");
  expect(await preference(page, "movie:693134")).toBeUndefined();
  await open(page, { id: 100088, series: true, number: 4 });
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, English");
});
test("failed subtitle claims do not replace the last working preference", async ({
  page,
}) => {
  await open(page);
  await choose(page, "English");
  await expect
    .poll(() => preference(page, "movie:693134"))
    .toMatchObject({ label: "English" });
  await page.evaluate(() => sessionStorage.setItem("test-subtitle-fail", "1"));
  await choose(page, "Português (BR)");
  expect(await preference(page, "movie:693134")).toMatchObject({
    label: "English",
  });
  await page.evaluate(() => sessionStorage.removeItem("test-subtitle-fail"));
  await open(page);
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, English");
});

test("a delayed preference read cannot replace a newer manual language choice", async ({
  page,
}) => {
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSubtitlePreference("movie:693134", {
      version: 1,
      enabled: true,
      label: "English",
    });
  });
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (
      ...args: Parameters<typeof original>
    ) {
      const request = original.apply(this, args);
      if (
        this.name === "settings" &&
        String(args[0]).startsWith("subtitle-preference:")
      ) {
        Object.defineProperty(request, "onsuccess", {
          set(handler) {
            request.addEventListener("success", (event) => {
              Object.assign(window, {
                releaseSubtitleRead: () => handler.call(request, event),
              });
            });
          },
        });
      }
      return request;
    };
  });
  await open(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          typeof (window as unknown as { releaseSubtitleRead?: () => void })
            .releaseSubtitleRead,
      ),
    )
    .toBe("function");
  await choose(page, "Português (BR)");
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, Português (BR)");
  await page.evaluate(async () => {
    (
      window as unknown as { releaseSubtitleRead: () => void }
    ).releaseSubtitleRead();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(
    await page.evaluate(() =>
      (
        window as unknown as { subtitleClaims: { label: string }[] }
      ).subtitleClaims.map((claim) => claim.label),
    ),
  ).toEqual(["Português (BR)"]);
  await expect(
    page.locator('[data-focus="player-subtitles"]'),
  ).toHaveAccessibleName("Subtitles, Português (BR)");
});

test("external subtitle toggles persist per title and override the global default", async ({
  page,
}) => {
  const { readFile } = await import("node:fs/promises");
  const bytes = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/prefs.mp4", (route) =>
    route.fulfill({
      contentType: "video/mp4",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: bytes,
    }),
  );
  await page.route("https://media.test/prefs.vtt", (route) =>
    route.fulfill({
      contentType: "text/vtt",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nExternal subtitles\n\n",
    }),
  );
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      playbackProvider: "native",
      subtitles: false,
    });
    await storage.setSource({
      key: "movie:693134",
      url: "https://media.test/prefs.mp4",
      subtitleUrl: "https://media.test/prefs.vtt",
    });
  });
  async function play() {
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    const resume = page.getByRole("dialog", {
      name: "Continue watching",
      exact: true,
    });
    await expect(page.locator("video").or(resume)).toBeVisible();
    if (await resume.isVisible())
      await page
        .getByRole("button", { name: "Start over", exact: true })
        .click();
    await expect(page.locator("video")).toBeVisible();
    await page.locator("video").evaluate((v: HTMLVideoElement) => {
      v.loop = true;
      v.pause();
    });
  }
  await play();
  const captions = page.locator('[data-focus="player-subtitles"]');
  await expect(captions).toHaveAccessibleName("Subtitles, off");
  await captions.click();
  await page
    .getByRole("button", { name: "Attached subtitles", exact: true })
    .click();
  await expect
    .poll(() => preference(page, "movie:693134"))
    .toMatchObject({ enabled: true, label: null });
  await play();
  await expect(captions).toHaveAccessibleName("Subtitles, Attached subtitles");
  await expect
    .poll(() =>
      page
        .locator("video track")
        .evaluate((track: HTMLTrackElement) => track.track.mode),
    )
    .toBe("showing");
  await captions.click();
  await page.getByRole("button", { name: "Off", exact: true }).click();
  await expect
    .poll(() => preference(page, "movie:693134"))
    .toMatchObject({ enabled: false });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setPreferences({
      ...(await storage.preferences()),
      subtitles: true,
    });
  });
  await play();
  await expect(captions).toHaveAccessibleName("Subtitles, off");
  await expect
    .poll(() =>
      page
        .locator("video track")
        .evaluate((track: HTMLTrackElement) => track.track.mode),
    )
    .toBe("hidden");
});
