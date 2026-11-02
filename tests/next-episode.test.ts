import { expect, it } from "vitest";
import { nextEpisodeOf } from "../src/lib/nextEpisode";
const seasons = [
  { number: 1, name: "Season 1", episodes: 3 },
  { number: 2, name: "Season 2", episodes: 2 },
];
it("uses the following episode in the same season", () => {
  expect(
    nextEpisodeOf({ type: "tv", seasons }, { season: 1, number: 1 }),
  ).toEqual({ season: 1, episode: 2 });
});
it("crosses into the next season", () => {
  expect(
    nextEpisodeOf({ type: "tv", seasons }, { season: 1, number: 3 }),
  ).toEqual({ season: 2, episode: 1 });
});
it("returns null at the last episode and for movies", () => {
  expect(
    nextEpisodeOf({ type: "tv", seasons }, { season: 2, number: 2 }),
  ).toBeNull();
  expect(nextEpisodeOf({ type: "movie" }, { season: 1, number: 1 })).toBeNull();
});
it("returns null without season data or for an unknown season", () => {
  expect(nextEpisodeOf({ type: "tv" }, { season: 1, number: 1 })).toBeNull();
  expect(
    nextEpisodeOf({ type: "tv", seasons }, { season: 9, number: 1 }),
  ).toBeNull();
});
