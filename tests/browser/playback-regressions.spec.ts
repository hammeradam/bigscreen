import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
import { readFile } from "node:fs/promises";
import { catalog } from "../fixtures/catalog";

test("Continue Watching uses the native source even when Cinezo is preferred", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  const media = catalog.find((m) => m.id === 693134)!;
  await page.evaluate(
    (media) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("cinesphere", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(["sources", "progress"], "readwrite");
          tx.objectStore("sources").put(
            { key: "movie:693134", url: "https://media.test/resume.mp4" },
            "movie:693134",
          );
          tx.objectStore("progress").put(
            {
              key: "movie:693134",
              media,
              seconds: 60,
              duration: 120,
              updatedAt: Date.now(),
            },
            "movie:693134",
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    media,
  );
  // Hold the request so this test checks player selection without a codec dependency.
  await page.route("https://media.test/resume.mp4", () => {});
  await page.reload();
  const card = page.locator('[data-focus="continue-movie:693134"]');
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await card.focus();
  const scrollTop = await page
    .locator(".home-page")
    .evaluate((el) => el.scrollTop);
  expect(scrollTop).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await page
    .getByRole("button", { name: "Continue watching", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Playback source" }),
  ).toHaveCount(0);
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/resume.mp4",
  );
  await expect(page.locator(".embed-content iframe")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  expect(await page.locator(".home-page").evaluate((el) => el.scrollTop)).toBe(
    scrollTop,
  );
});

async function seedHistory(
  page: Page,
  provider: "native" | "cinezo" | "vidsrc",
  url?: string,
) {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(
    ({ media, provider, url }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("cinesphere", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(
            ["settings", "progress", "sources"],
            "readwrite",
          );
          tx.objectStore("settings").put(
            { playbackProvider: provider, token: "fixture-token" },
            "preferences",
          );
          tx.objectStore("progress").put(
            {
              key: "movie:693134",
              media,
              seconds: 2,
              duration: 5,
              updatedAt: Date.now(),
            },
            "movie:693134",
          );
          if (url)
            tx.objectStore("sources").put(
              { key: "movie:693134", url },
              "movie:693134",
            );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { media: catalog.find((m) => m.id === 693134)!, provider, url },
  );
  await page.reload();
}

for (const provider of ["cinezo", "vidsrc", "native"] as const) {
  test(`${provider} details only promises resume when supported`, async ({
    page,
  }) => {
    await seedHistory(page, provider, "https://media.test/resume.mp4");
    await page.locator('[data-focus="hero-details"]').click();
    await expect(page.locator('[data-focus="details-play"]')).toHaveText(
      provider === "native" ? "Resume" : "Play",
    );
  });
}

for (const url of [undefined, "http://media.test/unsafe.mp4"]) {
  test(`native playback opens source editor for ${url ? "invalid" : "missing"} saved source`, async ({
    page,
  }) => {
    await seedHistory(page, "native", url);
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    await expect(
      page.getByRole("dialog", { name: "Playback source" }),
    ).toBeVisible();
    await expect(page.getByLabel("Video URL", { exact: true })).toHaveValue("");
    await expect(page.locator("video")).toHaveCount(0);
  });
}

test("native details resume directly while playback options still allow start over", async ({
  page,
}) => {
  // Keep the real media element and seek behavior. Supply long-form metadata
  // so the short fixture can exercise the player's near-end resume guard.
  await page.addInitScript(() => {
    document.addEventListener(
      "loadedmetadata",
      (event) => {
        if (event.target instanceof HTMLVideoElement) {
          Object.defineProperty(event.target, "duration", {
            configurable: true,
            value: 120,
          });
        }
      },
      true,
    );
    document.addEventListener(
      "play",
      (event) => {
        if (event.target instanceof HTMLVideoElement) event.target.pause();
      },
      true,
    );
  });
  const fixture = await readFile("tests/fixtures/flower.mp4");
  await page.route("https://media.test/resume.mp4", (route) => {
    const range = route
      .request()
      .headers()
      .range?.match(/bytes=(\d+)-(\d*)/);
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2]
      ? Math.min(Number(range[2]), fixture.length - 1)
      : fixture.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      contentType: "video/mp4",
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Accept-Ranges": "bytes",
        ...(range
          ? { "Content-Range": `bytes ${start}-${end}/${fixture.length}` }
          : {}),
      },
      body: fixture.subarray(start, end + 1),
    });
  });
  await seedHistory(page, "native", "https://media.test/resume.mp4");
  await page.locator('[data-focus="hero-details"]').click();
  const play = page.locator('[data-focus="details-play"]');
  await expect(play).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-focus="resume-continue"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(play).toBeFocused();
  await page.keyboard.press("Enter");
  await page
    .getByRole("button", { name: "Continue watching", exact: true })
    .click();
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/resume.mp4",
  );
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeCloseTo(2, 1);
  await page.locator('[data-focus="player-source"]').click();
  const options = page.getByRole("region", { name: "Playback options" });
  await expect(options.getByText("No selectable qualities")).toBeVisible();
  await options.getByRole("button", { name: "Edit media source" }).click();
  await expect(page.getByLabel("Video URL", { exact: true })).toHaveValue(
    "https://media.test/resume.mp4",
  );
  await page.getByRole("button", { name: "Start over", exact: true }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.readyState),
    )
    .toBeGreaterThan(0);
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBe(0);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Playback options", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Playback source" }),
  ).toBeVisible();
});

for (const provider of ["cinezo", "vidsrc"] as const) {
  test(`${provider} keeps app focus and recovers after hide, reload and native fallback`, async ({
    page,
  }) => {
    await page.route(
      provider === "cinezo"
        ? "https://www.cinezo.st/**"
        : "https://vidsrc.buzz/**",
      (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<button>Provider control</button>",
        }),
    );
    await seedHistory(page, provider);
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    await page
      .getByRole("button", { name: "Continue watching", exact: true })
      .click();
    const enter = page.getByRole("button", {
      name: "Watch fullscreen",
      exact: true,
    });
    await expect(enter).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Show player controls" }),
    ).toBeFocused();
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator("iframe")).toHaveCount(0);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: false,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const reload = page.getByRole("button", {
      name: "Reload player",
      exact: true,
    });
    await expect(reload).toBeFocused();
    await expect(page.locator("iframe")).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(page.locator("iframe")).toHaveCount(1);
    await expect(enter).toBeFocused();
    await page
      .getByRole("button", { name: "Use native player", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Playback source" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-focus="details-play"]')).toBeVisible();
  });

  test(`${provider} offers recovery for a stalled load`, async ({ page }) => {
    await page.route(
      provider === "cinezo"
        ? "https://www.cinezo.st/**"
        : "https://vidsrc.buzz/**",
      () => {},
    );
    await seedHistory(page, provider);
    await page.clock.install();
    await page.locator('[data-focus="hero-details"]').click();
    await page.locator('[data-focus="details-play"]').click();
    await page
      .getByRole("button", { name: "Continue watching", exact: true })
      .click();
    await page.clock.fastForward(13000);
    await expect(
      page.getByText("The provider is taking a while.", { exact: false }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Reload", exact: true }).click();
    await expect(
      page.getByText("Opening external player…", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Watch fullscreen", exact: true }),
    ).toBeFocused();
    await page
      .getByRole("button", { name: "Use native player", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Playback source" }),
    ).toBeVisible();
  });
}

test("native playback publishes display-only now-playing to the host", async ({
  page,
}) => {
  await asDirectHost(page);
  const states: Array<Record<string, unknown>> = [];
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: true } }),
  );
  await page.route("**/tv/commands", (route) =>
    route.fulfill({ json: { commands: [], paired: true } }),
  );
  await page.route("**/tv/state", (route) => {
    states.push(route.request().postDataJSON());
    return route.fulfill({ json: { accepted: true } });
  });
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  const media = catalog.find((m) => m.id === 693134)!;
  await page.evaluate(
    (media) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("cinesphere", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(["sources", "progress"], "readwrite");
          tx.objectStore("sources").put(
            { key: "movie:693134", url: "https://media.test/resume.mp4" },
            "movie:693134",
          );
          tx.objectStore("progress").put(
            {
              key: "movie:693134",
              media,
              seconds: 60,
              duration: 120,
              updatedAt: Date.now(),
            },
            "movie:693134",
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    media,
  );
  // Hold the request so this test checks reporting without a codec dependency.
  await page.route("https://media.test/resume.mp4", () => {});
  await page.reload();
  await page.locator('[data-focus="continue-movie:693134"]').click();
  await page
    .getByRole("button", { name: "Continue watching", exact: true })
    .click();
  await expect(page.locator("video")).toHaveAttribute(
    "src",
    "https://media.test/resume.mp4",
  );
  await expect
    .poll(
      () =>
        states.some(
          (state) =>
            (state.nowPlaying as { title?: string } | null)?.title ===
            "Dune: Part Two",
        ),
      { timeout: 10000 },
    )
    .toBe(true);
  const latest = states[states.length - 1];
  expect(latest.nowPlaying).toMatchObject({
    title: "Dune: Part Two",
    type: "movie",
    hasNext: false,
  });
  const body = JSON.stringify(latest);
  expect(latest).not.toHaveProperty("token");
  expect(body).not.toContain("token");
  expect(body).not.toContain("fixture-token");
});

test("VidSrc launch URL includes the real saved timestamp", async ({
  page,
}) => {
  await asDirectHost(page);
  const urls: string[] = [];
  await page.route("**/tv/status", (route) =>
    route.fulfill({ json: { mode: "app", paired: false } }),
  );
  await page.route("**/tv/provider", (route) => {
    urls.push(route.request().postDataJSON().url);
    return route.fulfill({ json: { accepted: true } });
  });
  await seedHistory(page, "vidsrc");
  await page.locator('[data-focus="hero-details"]').click();
  await page.locator('[data-focus="details-play"]').click();
  await page
    .getByRole("button", { name: "Continue watching", exact: true })
    .click();
  await expect
    .poll(() => urls[0])
    .toBe(
      "https://vidsrc.buzz/embed/movie/693134?autoplay=true&startAt=2&nativeStream=1",
    );
});

for (const restart of [false, true]) {
  test(`observed provider time imports after return and ${restart ? "restarts" : "resumes"} VidSrc`, async ({
    page,
  }) => {
    await asDirectHost(page);
    const urls: string[] = [];
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/provider", (route) => {
      urls.push(route.request().postDataJSON().url);
      return route.fulfill({ json: { accepted: true } });
    });
    await page.route("**/tv/provider-progress", (route) =>
      route.fulfill({
        json: [
          {
            key: "movie:693134",
            seconds: 125,
            duration: 7200,
            updatedAt: Date.now(),
            watched: false,
          },
        ],
      }),
    );
    await seedHistory(page, "vidsrc");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const request = indexedDB.open("cinesphere", 1);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("progress", "readwrite");
            const store = tx.objectStore("progress");
            const read = store.get("movie:693134");
            read.onsuccess = () =>
              store.put(
                {
                  ...read.result,
                  provider: "vidsrc",
                  positionKnown: false,
                  seconds: 0,
                  duration: 0,
                  updatedAt: 1,
                },
                "movie:693134",
              );
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
    );
    await page.reload();
    await page.locator('[data-focus="continue-movie:693134"]').click();
    await expect(
      page.getByRole("dialog", { name: "Continue watching" }),
    ).toContainText("2:05");
    await page
      .getByRole("button", {
        name: restart ? "Start over" : "Continue watching",
        exact: true,
      })
      .click();
    await expect
      .poll(() => urls[0])
      .toBe(
        `https://vidsrc.buzz/embed/movie/693134?autoplay=true&startAt=${restart ? 0 : 125}&nativeStream=1`,
      );
  });
}
