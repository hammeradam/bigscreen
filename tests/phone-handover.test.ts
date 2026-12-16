import { describe, expect, it } from "vitest";
import {
  catalogTokenMessage,
  libraryMessage,
  progressMessage,
  providerContextMessage,
} from "../src/features/phone/handover";
import type { Episode, Media, Progress } from "../src/types";

const media = { id: 1, type: "movie", title: "Alien" } as Media;

const entry = (overrides: Partial<Progress> = {}): Progress => ({
  key: "movie:1",
  media,
  seconds: 98,
  duration: 100,
  updatedAt: 10,
  ...overrides,
});

describe("phone handover messages", () => {
  it("publishes the effective watched state", () => {
    const parsed = JSON.parse(
      progressMessage([entry({ watched: undefined, seconds: 98 })]),
    );
    expect(parsed).toEqual({
      kind: "progress",
      entries: [{ key: "movie:1", watched: true, updatedAt: 10 }],
    });
  });

  it("keeps an unfinished episode unwatched", () => {
    const parsed = JSON.parse(
      progressMessage([entry({ watched: undefined, seconds: 20 })]),
    );
    expect(parsed.entries[0].watched).toBe(false);
  });

  it("sends keys and flags only, never media metadata", () => {
    const message = progressMessage([entry()]);
    expect(message).not.toContain("Alien");
    expect(JSON.parse(message).entries[0]).toEqual({
      key: "movie:1",
      watched: true,
      updatedAt: 10,
    });
  });

  it("caps progress at 500 newest entries", () => {
    const entries = Array.from({ length: 600 }, (_, index) =>
      entry({ key: `movie:${index + 1}`, updatedAt: index }),
    );
    const parsed = JSON.parse(progressMessage(entries));
    expect(parsed.entries).toHaveLength(500);
    expect(parsed.entries[0].updatedAt).toBe(599);
  });

  it("builds the token message with the language", () => {
    expect(JSON.parse(catalogTokenMessage("tmdb-token", "en-GB"))).toEqual({
      kind: "catalog-token",
      token: "tmdb-token",
      language: "en-GB",
    });
  });

  it("uses landscape loading artwork with poster and empty fallbacks", () => {
    const artwork = (backdrop: string | null, poster: string | null) =>
      JSON.parse(
        providerContextMessage(
          "launch-1",
          { ...media, backdrop, poster } as Media,
          undefined,
          null,
        ),
      ).artwork;
    expect(artwork("/scene.jpg", "/poster.jpg")).toBe(
      "https://image.tmdb.org/t/p/original/scene.jpg",
    );
    expect(artwork(null, "/poster.jpg")).toBe(
      "https://image.tmdb.org/t/p/w780/poster.jpg",
    );
    expect(artwork(null, null)).toBeNull();
  });

  it("builds the provider context with the next target and no secrets", () => {
    const message = providerContextMessage(
      "launch-1",
      media as Media,
      undefined,
      null,
    );
    expect(JSON.parse(message)).toEqual({
      kind: "provider-context",
      launchId: "launch-1",
      artwork: null,
      nowPlaying: {
        title: "Alien",
        poster: null,
        type: "movie",
        season: null,
        episode: null,
        episodeTitle: null,
        hasNext: false,
      },
      titleType: "movie",
      titleId: 1,
      next: null,
    });
    expect(message).not.toContain("token");
  });

  it("carries the playing episode and the next target for a series", () => {
    const episode = {
      id: 2,
      season: 2,
      number: 5,
      title: "When We Are in Need",
    } as Episode;
    const parsed = JSON.parse(
      providerContextMessage(
        "launch-2",
        { ...media, type: "tv" } as Media,
        episode,
        { season: 2, episode: 6 },
      ),
    );
    expect(parsed.nowPlaying).toMatchObject({
      title: "Alien",
      type: "tv",
      season: 2,
      episode: 5,
      episodeTitle: "When We Are in Need",
      hasNext: true,
    });
    expect(parsed.next).toEqual({ season: 2, episode: 6 });
    expect(parsed.titleId).toBe(1);
  });

  it("clamps the titles to the host limit", () => {
    const episode = {
      id: 2,
      season: 2,
      number: 5,
      title: "t".repeat(200),
    } as Episode;
    const parsed = JSON.parse(
      providerContextMessage(
        "launch-3",
        { ...media, type: "tv", title: "T".repeat(200) } as Media,
        episode,
        null,
      ),
    );
    expect(parsed.nowPlaying.title).toHaveLength(160);
    expect(parsed.nowPlaying.episodeTitle).toHaveLength(160);
    expect(parsed.nowPlaying.title).toBe("T".repeat(160));
    expect(parsed.nowPlaying.episodeTitle).toBe("t".repeat(160));
  });
});

it("publishes saved titles and only unfinished playback, newest first", () => {
  const parsed = JSON.parse(
    libraryMessage(
      [media],
      [
        entry({ seconds: 20, updatedAt: 1 }),
        entry({ seconds: 100, updatedAt: 3 }),
        entry({
          key: "tv:2:3:4",
          seconds: 30,
          updatedAt: 2,
          episode: { season: 3, number: 4 } as Episode,
        }),
      ],
    ),
  );
  expect(parsed.saved[0]).toMatchObject({ id: 1, title: "Alien" });
  expect(parsed.saved[0]).not.toHaveProperty("overview");
  expect(parsed.continuing.map((item: { key: string }) => item.key)).toEqual([
    "tv:2:3:4",
    "movie:1",
  ]);
  expect(parsed.continuing[0]).toMatchObject({ season: 3, episode: 4 });
  expect(JSON.parse(libraryMessage([], [])).saved).toEqual([]);
});

it("includes external player bookmarks with unknown timestamps in Continue Watching", () => {
  const bookmark = entry({
    seconds: 0,
    duration: 0,
    watched: false,
    provider: "vidsrc",
  });
  expect(JSON.parse(libraryMessage([], [bookmark])).continuing).toHaveLength(1);
  expect(
    JSON.parse(libraryMessage([], [{ ...bookmark, watched: true }])).continuing,
  ).toEqual([]);
});

it("includes durable watched history in the host projection after resume cleanup", () => {
  const payload = JSON.parse(
    progressMessage([], [{ key: "tv:10:1:1", watched: true, updatedAt: 1 }]),
  );
  expect(payload.entries).toEqual([
    { key: "tv:10:1:1", watched: true, updatedAt: 1 },
  ]);
});
it("projects only public following fields to the paired-phone library", () => {
  const value = {
    seriesId: 10,
    following: true,
    remindersEnabled: true,
    revision: 3,
    token: "private",
  };
  const payload = JSON.parse(libraryMessage([], [], [value]));
  expect(payload.follows).toEqual([
    { seriesId: 10, following: true, remindersEnabled: true },
  ]);
  expect(JSON.stringify(payload)).not.toContain("private");
});
