import { expect, it } from "vitest";
import { airedNextEpisode, nextSeasonNumber } from "../src/lib/nextEpisode";

const now = Date.parse("2026-11-02T12:00:00Z");
const seasons = [
  { number: 1, name: "Season 1", episodes: 3 },
  { number: 2, name: "Season 2", episodes: 2 },
];
const seasonOne = [1, 2, 3].map((number) => ({
  season: 1,
  number,
  airDate: `2026-10-0${number}`,
}));
const seasonTwo = [1, 2].map((number) => ({
  season: 2,
  number,
  airDate: `2026-10-1${number}`,
}));

it("uses the next aired episode in the same season", () => {
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons },
      episode: { season: 1, number: 1 },
      currentSeason: seasonOne,
      now,
    }),
  ).toEqual({ season: 1, episode: 2 });
});

it("treats an absent air date as aired", () => {
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons },
      episode: { season: 1, number: 1 },
      currentSeason: [{ season: 1, number: 2 }],
      now,
    }),
  ).toEqual({ season: 1, episode: 2 });
});

it("crosses into the first episode of the next season", () => {
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons },
      episode: { season: 1, number: 3 },
      currentSeason: seasonOne,
      nextSeason: seasonTwo,
      now,
    }),
  ).toEqual({ season: 2, episode: 1 });
});

it("refuses a candidate with a future air date", () => {
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons },
      episode: { season: 1, number: 1 },
      currentSeason: [{ season: 1, number: 2, airDate: "2026-12-01" }],
      now,
    }),
  ).toBeNull();
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons },
      episode: { season: 1, number: 3 },
      currentSeason: seasonOne,
      nextSeason: [{ season: 2, number: 1, airDate: "2026-12-01" }],
      now,
    }),
  ).toBeNull();
});

it("returns null without the current season cache", () => {
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons },
      episode: { season: 1, number: 1 },
      now,
    }),
  ).toBeNull();
});

it("returns null when the next season exists but is not cached", () => {
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons },
      episode: { season: 1, number: 3 },
      currentSeason: seasonOne,
      now,
    }),
  ).toBeNull();
});

it("returns null for movies", () => {
  expect(
    airedNextEpisode({
      media: { type: "movie" },
      episode: { season: 1, number: 1 },
      currentSeason: seasonOne,
      now,
    }),
  ).toBeNull();
});

it("returns null at the last episode when no next season exists", () => {
  expect(
    airedNextEpisode({
      media: { type: "tv", seasons: [seasons[0]] },
      episode: { season: 1, number: 3 },
      currentSeason: seasonOne,
      nextSeason: seasonTwo,
      now,
    }),
  ).toBeNull();
});

it("chooses the next season by number, not array order", () => {
  expect(
    nextSeasonNumber(
      {
        seasons: [
          { number: 3, name: "Season 3", episodes: 2 },
          { number: 2, name: "Season 2", episodes: 5 },
          { number: 4, name: "Season 4", episodes: 0 },
        ],
      },
      1,
    ),
  ).toBe(2);
  expect(nextSeasonNumber({ seasons }, 2)).toBeNull();
});
