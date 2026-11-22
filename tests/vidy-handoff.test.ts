import { describe, expect, it } from "vitest";
import * as handoff from "../src/lib/streamHandoff";
import { webProviderUrl, providerNames } from "../src/lib/providers";
import { preferencesSchema } from "../src/data/schemas";
import { defaults } from "../src/types";
const url = `http://127.0.0.1:9376/tv/vidy/${"a".repeat(32)}/manifest.m3u8`;
describe("Vidy provider and handoff", () => {
  it("maps movie and episode resume to progress and retains provider identity", () => {
    expect(
      webProviderUrl("vidy", { id: 693134, type: "movie" }, undefined, 90.9),
    ).toBe("https://www.vidy.st/movie/693134?autoplay=true&progress=90");
    expect(
      webProviderUrl(
        "vidy",
        { id: 1396, type: "tv" },
        { season: 1, number: 2 },
        0,
        true,
      ),
    ).toBe("https://www.vidy.st/tv/1396/1/2?autoplay=true&progress=0");
    expect(providerNames.vidy).toBe("Vidy");
    expect(
      preferencesSchema.parse({ ...defaults, playbackProvider: "vidy" })
        .playbackProvider,
    ).toBe("vidy");
  });
  it("accepts only exact opaque Vidy registrations", () => {
    expect(handoff.prepareVidyHlsStream({ url })).toEqual({ url });
  });
  it.each([
    url + "?url=https://evil.com",
    url + "#x",
    url.replace("127.0.0.1", "localhost"),
    url.replace("/vidy/", "/stream/"),
    url.replace("127.0.0.1", "user@127.0.0.1"),
  ])("rejects relay address %s", (bad) => {
    expect(() => handoff.prepareVidyHlsStream({ url: bad })).toThrow(
      "Invalid Vidy HLS handoff.",
    );
  });
});

it("fallback skip applies once to the same provider and title only", async () => {
  const { rememberStreamTarget, skipStreamOnce } =
    await import("../src/features/playback/streamReturn");
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => values.set(k, v),
      removeItem: (k: string) => values.delete(k),
    },
  });
  const media = {
    id: 1,
    type: "movie" as const,
    title: "Sample",
    overview: "",
    year: "2024",
    genres: [],
    poster: null,
    backdrop: null,
  };
  skipStreamOnce("movie:1", "vidy");
  expect(rememberStreamTarget(media, undefined, false, "other", "vidsrc")).toBe(
    true,
  );
  expect(rememberStreamTarget(media, undefined, false, "same", "vidy")).toBe(
    false,
  );
  expect(rememberStreamTarget(media, undefined, false, "next", "vidy")).toBe(
    true,
  );
});

it("retains Vidy through captured playback, episode launch and persisted progress", async () => {
  const { createPlaybackController } =
    await import("../src/features/playback/store");
  const { progressSchema } = await import("../src/data/schemas");
  const media = {
    id: 1396,
    type: "tv" as const,
    title: "Breaking Bad",
    overview: "",
    year: "2008",
    genres: [],
    poster: null,
    backdrop: null,
  };
  const episode = {
    id: 1,
    season: 1,
    number: 1,
    title: "Pilot",
    overview: "",
    still: null,
  };
  const controller = createPlaybackController({
    source: async () => undefined,
    preferences: () => ({ ...defaults, playbackSetupComplete: true }),
    restart: () => false,
    report: () => {},
  });
  controller.startCaptured({ media, episode }, "", false, {
    launchId: "vidy-session",
    subtitleLabels: ["hun"],
    hls: { url },
    provider: "vidy",
  });
  expect(controller.store.state).toMatchObject({
    kind: "native",
    source: { captureProvider: "vidy", hls: { url }, subtitleLabels: ["hun"] },
  });
  await controller.requestPlay(
    { media, episode: { ...episode, id: 2, number: 2 } },
    "vidy",
    true,
    false,
  );
  expect(controller.store.state).toMatchObject({
    kind: "web",
    provider: "vidy",
    target: { episode: { number: 2 } },
  });
  expect(
    progressSchema.parse({
      provider: "vidy",
      key: "tv:1396:1:1",
      media,
      episode,
      seconds: 21,
      duration: 3501,
      updatedAt: Date.now(),
    }).provider,
  ).toBe("vidy");
});

it("does not accept metadata or an audio-only timeline as decoded picture", () => {
  const sample = {
    videoWidth: 1920,
    getVideoPlaybackQuality: () => ({
      totalVideoFrames: 0,
      droppedVideoFrames: 0,
    }),
  };
  expect(handoff.hasStreamPicture(sample)).toBe(false);
  expect(
    handoff.hasStreamPicture({
      ...sample,
      getVideoPlaybackQuality: () => ({
        totalVideoFrames: 10,
        droppedVideoFrames: 10,
      }),
    }),
  ).toBe(false);
  expect(
    handoff.hasStreamPicture({
      ...sample,
      getVideoPlaybackQuality: () => ({
        totalVideoFrames: 11,
        droppedVideoFrames: 10,
      }),
    }),
  ).toBe(true);
  expect(
    handoff.hasStreamPicture({ videoWidth: 1920, webkitDecodedFrameCount: 1 }),
  ).toBe(true);
  expect(
    handoff.hasStreamPicture({ videoWidth: 0, webkitDecodedFrameCount: 100 }),
  ).toBe(false);
});

it("preserves bounded Vidy network and media error categories without raw error text", () => {
  expect(handoff.vidyStreamErrorMessage("networkError", 502)).toBe(
    "Vidy stream request failed (HTTP 502). Retry or open Vidy.",
  );
  expect(handoff.vidyStreamErrorMessage("mediaError", undefined)).toBe(
    "Vidy could not process the stream's audio or video. Retry or open Vidy.",
  );
  expect(
    handoff.vidyStreamErrorMessage("https://private.invalid/token", 99999),
  ).toBe("This stream could not be played. Retry or open Vidy.");
});
