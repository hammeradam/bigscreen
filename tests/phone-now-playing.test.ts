import { expect, it } from "vitest";
import {
  currentNowPlaying,
  nativeNowPlaying,
  publishNowPlaying,
} from "../src/features/phone/nowPlaying";
import type { NowPlaying } from "../src/platform/directProtocol";
import type { Episode, Media } from "../src/types";

const series: Media = {
  id: 100088,
  type: "tv",
  title: "The Last of Us",
  overview: "A series",
  year: "2023",
  poster: "/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg",
  backdrop: null,
  genres: ["Drama"],
};
const episode: Episode = {
  id: 206,
  number: 6,
  season: 2,
  title: "Kin",
  overview: "An episode",
  still: null,
};
const movie: NowPlaying = {
  title: "Dune: Part Two",
  poster: null,
  type: "movie",
  season: null,
  episode: null,
  episodeTitle: null,
  hasNext: false,
};

it("returns the published now-playing value", () => {
  publishNowPlaying(movie);
  expect(currentNowPlaying()).toBe(movie);
});

it("returns null after the value is cleared", () => {
  publishNowPlaying(movie);
  publishNowPlaying(null);
  expect(currentNowPlaying()).toBeNull();
});

it("builds the tv card with the next marker", () => {
  expect(nativeNowPlaying(series, episode, true)).toEqual({
    title: "The Last of Us",
    poster: "https://image.tmdb.org/t/p/w342/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg",
    type: "tv",
    season: 2,
    episode: 6,
    episodeTitle: "Kin",
    hasNext: true,
  });
});

it("rejects an episode outside the host bounds", () => {
  expect(nativeNowPlaying(series, { ...episode, season: 0 }, false)).toBeNull();
  expect(
    nativeNowPlaying(series, { ...episode, number: 1001 }, false),
  ).toBeNull();
  expect(nativeNowPlaying(series, undefined, false)).toBeNull();
});

it("publishes no season fields for a movie", () => {
  expect(
    nativeNowPlaying(
      { ...series, id: 693134, type: "movie", title: "Dune: Part Two" },
      undefined,
      false,
    ),
  ).toEqual({
    title: "Dune: Part Two",
    poster: "https://image.tmdb.org/t/p/w342/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg",
    type: "movie",
    season: null,
    episode: null,
    episodeTitle: null,
    hasNext: false,
  });
});

it("clamps the titles to the host limit", () => {
  const long = nativeNowPlaying(
    { ...series, title: "T".repeat(200) },
    { ...episode, title: "t".repeat(200) },
    true,
  );
  expect(long?.title).toHaveLength(160);
  expect(long?.episodeTitle).toHaveLength(160);
  expect(long?.title).toBe("T".repeat(160));
  expect(long?.episodeTitle).toBe("t".repeat(160));
});
