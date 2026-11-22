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
test("OpenSubtitles works with no provider tracks and Off clears downloaded cues", async ({
  page,
}) => {
  await page.route("**/tv/opensubtitles/search", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      id: 693134,
      type: "movie",
      language: "en",
    });
    return route.fulfill({
      json: { results: [{ fileId: 42, language: "en", label: "Dune WEB" }] },
    });
  });
  await page.route("**/tv/opensubtitles/download", (route) =>
    route.fulfill({
      json: {
        text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nOpenSubtitles cue\n\n",
      },
    }),
  );
  await open(page, { labels: [] });
  const button = page.getByRole("button", {
    name: "Subtitles, off",
    exact: true,
  });
  await button.click();
  await expect(
    page.getByText("No subtitles supplied for this video."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  await page
    .getByRole("button", { name: "Search subtitles", exact: true })
    .click();
  await page.getByRole("button", { name: "English · Dune WEB" }).click();
  await expect(page.locator("video track")).toHaveAttribute(
    "label",
    "OpenSubtitles · en · Dune WEB",
  );
  expect(
    await page.evaluate(async () => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      return storage.savedSubtitle("movie:693134");
    }),
  ).toMatchObject({
    version: 1,
    provider: "opensubtitles",
    fileId: 42,
    language: "en",
    label: "OpenSubtitles · en · Dune WEB",
  });
  await page.getByRole("button", { name: /Subtitles, OpenSubtitles/ }).click();
  const downloaded = page.locator('[data-focus="subtitle-downloaded"]');
  await expect(downloaded).toHaveAttribute("aria-pressed", "true");
  await expect(downloaded).toBeFocused();
  await downloaded.click();
  expect(
    await page.evaluate(
      () => (window as unknown as { subtitleClaims: unknown[] }).subtitleClaims,
    ),
  ).toEqual([]);
  await page.getByRole("button", { name: /Subtitles, OpenSubtitles/ }).click();
  await page.getByRole("button", { name: "Off", exact: true }).click();
  await expect(page.locator("video track")).toHaveCount(0);
  expect(
    await page.evaluate(async () => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      return storage.savedSubtitle("movie:693134");
    }),
  ).toBeUndefined();
});

test("OpenSubtitles setup, empty results, errors and Back keep provider tracks", async ({
  page,
}) => {
  await page.route("**/tv/opensubtitles/search", (route) =>
    route.fulfill({
      json: {
        error: "OpenSubtitles setup required. Add your API key to search.",
      },
    }),
  );
  await page.route("**/tv/opensubtitles/configure", (route) =>
    route.fulfill({ json: { configured: true } }),
  );
  await open(page);
  await page
    .getByRole("button", { name: "Subtitles, off", exact: true })
    .click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page
    .getByRole("button", { name: "Subtitles, English", exact: true })
    .click();
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  await page
    .getByRole("button", { name: "Search subtitles", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("setup required");
  await page
    .getByRole("button", { name: "OpenSubtitles setup", exact: true })
    .click();
  await page.getByLabel("API key", { exact: true }).fill("private-key");
  await page.getByRole("button", { name: "Save OpenSubtitles setup" }).click();
  await expect(page.getByLabel("API key", { exact: true })).toHaveCount(0);
  await page.route("**/tv/opensubtitles/search", (route) =>
    route.fulfill({ json: { results: [] } }),
  );
  await page
    .getByRole("button", { name: "Search subtitles", exact: true })
    .click();
  await expect(
    page.getByText("No subtitles found in this language."),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Find on OpenSubtitles" }),
  ).toBeFocused();
  await expect(page.locator("video track")).toHaveAttribute("label", "English");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Subtitles, English", exact: true }),
  ).toBeFocused();
});

test("failed OpenSubtitles download preserves active provider cues and ignores late search", async ({
  page,
}) => {
  await open(page);
  await page
    .getByRole("button", { name: "Subtitles, off", exact: true })
    .click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page
    .getByRole("button", { name: "Subtitles, English", exact: true })
    .click();
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  await page.route("**/tv/opensubtitles/search", (route) =>
    route.fulfill({
      json: { results: [{ fileId: 42, language: "en", label: "Dune WEB" }] },
    }),
  );
  await page.route("**/tv/opensubtitles/download", (route) =>
    route.fulfill({ json: { error: "OpenSubtitles download limit reached." } }),
  );
  await page
    .getByRole("button", { name: "Search subtitles", exact: true })
    .click();
  await page.getByRole("button", { name: "English · Dune WEB" }).click();
  await expect(page.getByRole("alert")).toContainText("limit reached");
  await expect(page.locator("video track")).toHaveAttribute("label", "English");
  await page.route("**/tv/opensubtitles/download", (route) =>
    route.fulfill({ json: { text: "WEBVTT\n\n" } }),
  );
  await page.getByRole("button", { name: "English · Dune WEB" }).click();
  await expect(page.getByRole("alert")).toContainText("could not be loaded");
  await expect(page.locator("video track")).toHaveAttribute("label", "English");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/tv/opensubtitles/search", async (route) => {
    await pending;
    await route
      .fulfill({
        json: {
          results: [{ fileId: 43, language: "en", label: "Late result" }],
        },
      })
      .catch(() => {});
  });
  await page
    .getByRole("button", { name: "Search subtitles", exact: true })
    .click();
  await expect(
    page.getByText("Searching OpenSubtitles…", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  release();
  await expect(
    page.getByRole("button", { name: "Find on OpenSubtitles" }),
  ).toBeFocused();
  await expect(page.getByText("en · Late result")).toHaveCount(0);
  await expect(page.locator("video track")).toHaveAttribute("label", "English");
});

test("subtitle language changes using remote keys", async ({ page }) => {
  await open(page, { labels: [] });
  await page
    .getByRole("button", { name: "Subtitles, off", exact: true })
    .click();
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  // Wait for the menu's initial animation-frame focus before moving it.
  await expect(
    page.getByRole("button", { name: "Search subtitles", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Subtitle language, English" })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "English", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("button", { name: "Magyar", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Subtitle language, Magyar" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("button", { name: "Search subtitles", exact: true }),
  ).toBeFocused();
  await page.route("**/tv/opensubtitles/search", (route) => {
    expect(route.request().postDataJSON().language).toBe("hu");
    return route.fulfill({ json: { results: [] } });
  });
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("No subtitles found in this language."),
  ).toBeVisible();
});

test("nested language and setup Back restore the search controls", async ({
  page,
}) => {
  await open(page);
  await page.locator('[data-focus="player-subtitles"]').click();
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  await page.locator('[data-focus="opensubs-language"]').click();
  await page
    .getByRole("button", { name: "Português (Brasil)", exact: true })
    .click();
  await expect(
    page.locator('[data-focus="opensubs-language"]'),
  ).toHaveAccessibleName("Subtitle language, Português (Brasil)");
  await page.locator('[data-focus="opensubs-language"]').click();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="opensubs-language"]')).toBeFocused();
  await page
    .getByRole("button", { name: "OpenSubtitles setup", exact: true })
    .click();
  await expect(page.getByLabel("API key", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-focus="opensubs-setup"]')).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Search subtitles", exact: true }),
  ).toBeVisible();
});

for (const [language, name] of [
  ["pt-BR", "Português (Brasil)"],
  ["zh-CN", "中文"],
]) {
  test(`preserves initial search language ${language}`, async ({ page }) => {
    await page.evaluate(async (language) => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      await storage.setPreferences({
        ...(await storage.preferences()),
        language,
      });
    }, language);
    await open(page);
    await page.locator('[data-focus="player-subtitles"]').click();
    await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
    await expect(
      page.locator('[data-focus="opensubs-language"]'),
    ).toHaveAccessibleName(`Subtitle language, ${name}`);
  });
}

test("search and download keep focus usable and a failed file can be retried", async ({
  page,
}) => {
  await open(page);
  await page.locator('[data-focus="player-subtitles"]').click();
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  let finishSearch!: () => void;
  const search = new Promise<void>((resolve) => {
    finishSearch = resolve;
  });
  await page.route("**/tv/opensubtitles/search", async (route) => {
    await search;
    await route.fulfill({
      json: { results: [{ fileId: 42, language: "en", label: "Dune WEB" }] },
    });
  });
  await page
    .getByRole("button", { name: "Search subtitles", exact: true })
    .click();
  await expect(
    page.getByText("Searching OpenSubtitles…", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Back to subtitles", exact: true }),
  ).toBeFocused();
  finishSearch();
  const result = page.getByRole("button", {
    name: "English · Dune WEB",
    exact: true,
  });
  await expect(result).toBeFocused();
  let finishDownload!: () => void;
  const download = new Promise<void>((resolve) => {
    finishDownload = resolve;
  });
  await page.route("**/tv/opensubtitles/download", async (route) => {
    await download;
    await route.fulfill({ json: { error: "Download limit reached." } });
  });
  await result.click();
  await expect(
    page.getByText("Loading Dune WEB…", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Back to subtitles", exact: true }),
  ).toBeFocused();
  finishDownload();
  await expect(page.getByRole("alert")).toContainText(
    "Download limit reached.",
  );
  await expect(result).toBeFocused();
});

test("focused subtitle rows keep readable text contrast", async ({ page }) => {
  await open(page);
  await page.locator('[data-focus="player-subtitles"]').click();
  const off = page.getByRole("button", { name: "Off", exact: true });
  await expect(off).toBeFocused();
  const english = page.getByRole("button", { name: "English", exact: true });
  await english.focus();
  const contrast = await english.evaluate((element) => {
    const style = getComputedStyle(element);
    const luminance = (color: string) => {
      const rgb = color
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map(Number);
      const linear = rgb.map((value) => {
        const channel = value / 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    const text = luminance(style.color);
    const background = luminance(style.backgroundColor);
    return (
      (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05)
    );
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
});

test("long release labels stay inside their rows in a scrollable list", async ({
  page,
}) => {
  const long = "Dune.Part.Two.2024.2160p.WEB-DL.DDP5.1.Atmos.H.265.".repeat(6);
  await page.route("**/tv/opensubtitles/search", (route) =>
    route.fulfill({
      json: {
        results: Array.from({ length: 12 }, (_, index) => ({
          fileId: index + 1,
          language: "en",
          label: long,
        })),
      },
    }),
  );
  await open(page);
  await page.locator('[data-focus="player-subtitles"]').click();
  await page.getByRole("button", { name: "Find on OpenSubtitles" }).click();
  await page
    .getByRole("button", { name: "Search subtitles", exact: true })
    .click();
  const row = page.locator('[data-focus="opensubs-result-6"]');
  const bounds = await row.evaluate((element) => ({
    row: element.getBoundingClientRect().height,
    text: element.querySelector(".subtitle-row-copy")!.getBoundingClientRect()
      .height,
  }));
  expect(bounds.row).toBeGreaterThanOrEqual(bounds.text);
});

test("restores the saved OpenSubtitles track when the same playback opens", async ({
  page,
}) => {
  let searches = 0;
  let downloads = 0;
  await page.route("**/tv/opensubtitles/search", (route) => {
    searches++;
    expect(route.request().postDataJSON()).toMatchObject({
      type: "movie",
      id: 693134,
      language: "en",
    });
    return route.fulfill({
      json: { results: [{ fileId: 42, language: "en", label: "Dune WEB" }] },
    });
  });
  await page.route("**/tv/opensubtitles/download", (route) => {
    downloads++;
    expect(route.request().postDataJSON()).toEqual({ fileId: 42 });
    return route.fulfill({
      json: {
        text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nSaved cue\n\n",
      },
    });
  });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSubtitlePreference("movie:693134", {
      version: 1,
      enabled: true,
      label: "OpenSubtitles · en · Dune WEB",
    });
    await storage.setSavedSubtitle("movie:693134", {
      version: 1,
      provider: "opensubtitles",
      fileId: 42,
      language: "en",
      label: "OpenSubtitles · en · Dune WEB",
      savedAt: 1,
    });
  });
  await open(page, { labels: [] });
  await expect(page.locator("video track")).toHaveAttribute(
    "label",
    "OpenSubtitles · en · Dune WEB",
  );
  expect(searches).toBe(1);
  expect(downloads).toBe(1);
});

test("does not restore a saved track when subtitles were turned off", async ({
  page,
}) => {
  let searches = 0;
  await page.route("**/tv/opensubtitles/search", (route) => {
    searches++;
    return route.fulfill({ json: { results: [] } });
  });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSubtitlePreference("movie:693134", {
      version: 1,
      enabled: false,
      label: null,
    });
    await storage.setSavedSubtitle("movie:693134", {
      version: 1,
      provider: "opensubtitles",
      fileId: 42,
      language: "en",
      label: "OpenSubtitles · en · Dune WEB",
      savedAt: 1,
    });
  });
  await open(page, { labels: [] });
  await page.waitForTimeout(500);
  expect(searches).toBe(0);
  await expect(page.locator("video track")).toHaveCount(0);
});

test("does not carry a saved track into another episode", async ({ page }) => {
  let searches = 0;
  await page.route("**/tv/opensubtitles/search", (route) => {
    searches++;
    return route.fulfill({ json: { results: [] } });
  });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSubtitlePreference("tv:693134", {
      version: 1,
      enabled: true,
      label: "OpenSubtitles · en · Dune WEB",
    });
    await storage.setSavedSubtitle("tv:693134:1:1", {
      version: 1,
      provider: "opensubtitles",
      fileId: 42,
      language: "en",
      label: "OpenSubtitles · en · Dune WEB",
      savedAt: 1,
    });
  });
  await open(page, { series: true, number: 2 });
  await page.waitForTimeout(500);
  expect(searches).toBe(0);
  await expect(page.locator("video track")).toHaveCount(0);
});

test("opening the subtitle menu cancels a pending restore", async ({
  page,
}) => {
  let searches = 0;
  let started: () => void = () => {};
  const searchStarted = new Promise<void>((resolve) => (started = resolve));
  let release: () => void = () => {};
  const hold = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/tv/opensubtitles/search", async (route) => {
    searches++;
    started();
    await hold;
    await route.fulfill({
      json: { results: [{ fileId: 42, language: "en", label: "Dune WEB" }] },
    });
  });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSubtitlePreference("movie:693134", {
      version: 1,
      enabled: true,
      label: "OpenSubtitles · en · Dune WEB",
    });
    await storage.setSavedSubtitle("movie:693134", {
      version: 1,
      provider: "opensubtitles",
      fileId: 42,
      language: "en",
      label: "OpenSubtitles · en · Dune WEB",
      savedAt: 1,
    });
  });
  await open(page, { labels: [] });
  await searchStarted;
  await page.locator('[data-focus="player-subtitles"]').click();
  release();
  await page.waitForTimeout(500);
  expect(searches).toBe(1);
  await expect(page.locator("video track")).toHaveCount(0);
  expect(
    await page.evaluate(async () => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      return storage.savedSubtitle("movie:693134");
    }),
  ).toBeDefined();
});

test("a saved track missing from the results is cleared and reported", async ({
  page,
}) => {
  let downloads = 0;
  await page.route("**/tv/opensubtitles/search", (route) =>
    route.fulfill({
      json: { results: [{ fileId: 7, language: "en", label: "Other" }] },
    }),
  );
  await page.route("**/tv/opensubtitles/download", (route) => {
    downloads++;
    return route.fulfill({ json: { text: "WEBVTT\n\n" } });
  });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSubtitlePreference("movie:693134", {
      version: 1,
      enabled: true,
      label: "OpenSubtitles · en · Dune WEB",
    });
    await storage.setSavedSubtitle("movie:693134", {
      version: 1,
      provider: "opensubtitles",
      fileId: 42,
      language: "en",
      label: "OpenSubtitles · en · Dune WEB",
      savedAt: 1,
    });
  });
  await open(page, { labels: [] });
  await expect(page.getByRole("alert")).toContainText(
    "Your saved OpenSubtitles subtitle is no longer available.",
  );
  expect(downloads).toBe(0);
  await expect(page.locator("video track")).toHaveCount(0);
  expect(
    await page.evaluate(async () => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      return storage.savedSubtitle("movie:693134");
    }),
  ).toBeUndefined();
});

test("a transient restore failure keeps the saved track for the next attempt", async ({
  page,
}) => {
  let searches = 0;
  await page.route("**/tv/opensubtitles/search", (route) => {
    searches++;
    return route.fulfill({
      json: { error: "OpenSubtitles is unavailable. Try again." },
    });
  });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setSubtitlePreference("movie:693134", {
      version: 1,
      enabled: true,
      label: "OpenSubtitles · en · Dune WEB",
    });
    await storage.setSavedSubtitle("movie:693134", {
      version: 1,
      provider: "opensubtitles",
      fileId: 42,
      language: "en",
      label: "OpenSubtitles · en · Dune WEB",
      savedAt: 1,
    });
  });
  await open(page, { labels: [] });
  await expect(page.getByRole("alert")).toContainText(
    "Your saved OpenSubtitles subtitle could not be restored.",
  );
  expect(searches).toBe(1);
  await expect(page.locator("video track")).toHaveCount(0);
  await expect(page.locator('[data-focus="player-subtitles"]')).toBeEnabled();
  expect(
    await page.evaluate(async () => {
      const { storage } = await import("/src/lib/" + "storage.ts");
      return storage.savedSubtitle("movie:693134");
    }),
  ).toMatchObject({ fileId: 42 });
});
