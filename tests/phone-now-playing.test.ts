import { expect, it } from "vitest";
import {
  currentNowPlaying,
  publishNowPlaying,
} from "../src/features/phone/nowPlaying";
import type { NowPlaying } from "../src/platform/directProtocol";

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
