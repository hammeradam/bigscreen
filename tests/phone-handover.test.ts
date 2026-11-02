import { describe, expect, it } from "vitest";
import {
  catalogTokenMessage,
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
