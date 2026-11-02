import { describe, expect, it } from "vitest";
import { defaultEpisode, latestMark } from "../src/phone/core/continue";
import type { EpisodeSummary, ProgressMark } from "../src/phone/core/catalog";

const episode = (number: number, airDate = "2020-01-01"): EpisodeSummary => ({
  season: 1,
  number,
  title: `Episode ${number}`,
  airDate,
});
const episodes = [1, 2, 3, 4].map((number) => episode(number));

describe("phone continuation", () => {
  it("resumes an in-progress episode", () => {
    const progress: Record<string, ProgressMark> = {
      "tv:5:1:2": { watched: false, updatedAt: 2 },
    };
    expect(defaultEpisode(5, 1, episodes, progress)).toEqual(episode(2));
  });

  it("takes the first unwatched episode after the latest watched one", () => {
    const progress: Record<string, ProgressMark> = {
      "tv:5:1:2": { watched: true, updatedAt: 2 },
      "tv:5:1:3": { watched: true, updatedAt: 3 },
    };
    expect(defaultEpisode(5, 1, episodes, progress)).toEqual(episode(4));
  });

  it("returns null when every episode is watched", () => {
    const progress: Record<string, ProgressMark> = {
      "tv:5:1:1": { watched: true, updatedAt: 1 },
      "tv:5:1:2": { watched: true, updatedAt: 2 },
      "tv:5:1:3": { watched: true, updatedAt: 3 },
      "tv:5:1:4": { watched: true, updatedAt: 4 },
    };
    expect(defaultEpisode(5, 1, episodes, progress)).toBeNull();
  });

  it("ignores future-dated episodes", () => {
    const progress: Record<string, ProgressMark> = {
      "tv:5:1:3": { watched: true, updatedAt: 3 },
    };
    const future = [...episodes.slice(0, 3), episode(4, "2999-01-01")];
    expect(defaultEpisode(5, 1, future, progress)).toBeNull();
  });

  it("ignores other titles and other seasons", () => {
    const progress: Record<string, ProgressMark> = {
      "tv:6:1:3": { watched: false, updatedAt: 9 },
      "tv:5:2:1": { watched: true, updatedAt: 4 },
    };
    expect(latestMark(5, progress)).toEqual({
      season: 2,
      number: 1,
      watched: true,
      updatedAt: 4,
    });
    expect(defaultEpisode(5, 1, episodes, progress)).toEqual(episode(1));
  });

  it("starts at the first aired episode without progress", () => {
    expect(defaultEpisode(5, 1, episodes, {})).toEqual(episode(1));
  });
});
