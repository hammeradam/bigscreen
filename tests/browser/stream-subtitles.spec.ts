import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";

test("captured subtitles start off and switch on demand", async ({ page }) => {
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
  // Hold the segment request so the player keeps buffering without a fatal error.
  await page.route("https://segment.example.com/**", () => {});
  await page.addInitScript(() => {
    (
      window as unknown as {
        cinesphereDirect: { postMessage: (text: string) => void };
      }
    ).cinesphereDirect = {
      postMessage(text) {
        const message = JSON.parse(text);
        if (message.kind === "stream-claim")
          window.dispatchEvent(
            new CustomEvent("cinesphere-stream", {
              detail: {
                launchId: "stream-subs",
                base: "https://vidsrc.buzz/_stream?id=1",
                playlist:
                  "#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nhttps://segment.example.com/1.ts\n#EXT-X-ENDLIST",
                subtitles: ["English", "Português (BR)"],
              },
            }),
          );
        if (message.kind === "subtitle-claim") {
          const claims = (window as unknown as { subtitleClaims: unknown[] })
            .subtitleClaims;
          claims.push(message);
          setTimeout(
            () =>
              window.dispatchEvent(
                new CustomEvent("cinesphere-subtitle", {
                  detail: {
                    label: message.label,
                    text:
                      message.label === "English"
                        ? "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nHello from VidSrc\n\n"
                        : "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nOlá do VidSrc\n\n",
                  },
                }),
              ),
            0,
          );
        }
      },
    };
    (window as unknown as { subtitleClaims: unknown[] }).subtitleClaims = [];
    const revoked: string[] = [];
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
      revoke(url);
    };
    (window as unknown as { revokedObjectUrls: string[] }).revokedObjectUrls =
      revoked;
  });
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
        launchId: "stream-subs",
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
  await expect(page.locator(".player-page")).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Playback interrupted" }),
  ).toHaveCount(0);

  const subtitlesButton = page.locator('[data-focus="player-subtitles"]');
  await expect(subtitlesButton).toBeEnabled();
  await expect(subtitlesButton).toHaveAccessibleName("Subtitles, off");
  await expect(subtitlesButton).toHaveText("");
  await expect(subtitlesButton).toHaveAttribute("aria-expanded", "false");
  expect(
    await page.evaluate(
      () => document.querySelector("video")!.textTracks.length,
    ),
  ).toBe(0);

  await subtitlesButton.click();
  const popup = page.getByRole("region", { name: "Subtitles" });
  await expect(popup).toBeVisible();
  await expect(subtitlesButton).toHaveAttribute("aria-expanded", "true");
  await page.locator("video").evaluate((v: HTMLVideoElement) => v.pause());
  const beforeMediaKey = await page
    .locator("video")
    .evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.evaluate(() => {
    for (const type of ["keydown", "keyup"]) {
      const event = new KeyboardEvent(type, {
        keyCode: 417,
        bubbles: true,
        cancelable: true,
      });
      Object.assign(event, { cinesphereHold: true });
      document.activeElement!.dispatchEvent(event);
    }
  });
  expect(
    await page
      .locator("video")
      .evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBe(beforeMediaKey);

  await expect(popup.getByRole("button", { name: "Off" })).toBeVisible();
  await expect(
    popup.getByRole("button", { name: "English", exact: true }),
  ).toBeVisible();
  await expect(
    popup.getByRole("button", { name: "Português (BR)", exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-focus="subtitle-off"]')).toBeFocused();

  await popup.getByRole("button", { name: "English", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { subtitleClaims: unknown[] }).subtitleClaims,
      ),
    )
    .toEqual([
      {
        kind: "subtitle-claim",
        launchId: "stream-subs",
        label: "English",
      },
    ]);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const track = document.querySelector("video")!.textTracks[0];
        if (!track) return null;
        return {
          label: track.label,
          cues: Array.from(track.cues ?? []).map((cue) => (cue as VTTCue).text),
        };
      }),
    )
    .toEqual({ label: "English", cues: ["Hello from VidSrc"] });

  await expect(subtitlesButton).toHaveAccessibleName("Subtitles, English");
  await expect(subtitlesButton).toHaveAttribute("aria-expanded", "false");
  const englishUrl = await page.evaluate(() =>
    document.querySelector("video track")!.getAttribute("src")!,
  );
  await subtitlesButton.click();
  await page
    .getByRole("region", { name: "Subtitles" })
    .getByRole("button", { name: "Português (BR)", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const tracks = document.querySelector("video")!.textTracks;
        if (tracks.length !== 1) return { count: tracks.length };
        return {
          count: 1,
          label: tracks[0].label,
          cues: Array.from(tracks[0].cues ?? []).map(
            (cue) => (cue as VTTCue).text,
          ),
        };
      }),
    )
    .toEqual({ count: 1, label: "Português (BR)", cues: ["Olá do VidSrc"] });
  const portugueseUrl = await page.evaluate(() =>
    document.querySelector("video track")!.getAttribute("src")!,
  );
  expect(portugueseUrl).not.toBe(englishUrl);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { revokedObjectUrls: string[] })
            .revokedObjectUrls,
      ),
    )
    .toEqual([englishUrl]);

  await subtitlesButton.click();
  await page
    .getByRole("region", { name: "Subtitles" })
    .getByRole("button", { name: "Off" })
    .click();
  expect(
    await page.evaluate(
      () => document.querySelector("video")!.textTracks.length,
    ),
  ).toBe(0);
  await expect(subtitlesButton).toHaveAccessibleName("Subtitles, off");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { revokedObjectUrls: string[] })
            .revokedObjectUrls,
      ),
    )
    .toEqual([englishUrl, portugueseUrl]);

  await subtitlesButton.click();
  await expect(page.getByRole("region", { name: "Subtitles" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Subtitles" })).toHaveCount(0);
  await expect(page.locator(".player-page")).toBeVisible();
  await expect(page.locator('[data-focus="player-subtitles"]')).toBeFocused();
});
