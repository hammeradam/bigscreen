import { expect, it } from "vitest";
import { vidsrcUrl } from "../src/lib/providers";
it("builds documented movie and episode embeds using TMDB IDs", () => {
  expect(vidsrcUrl({ type: "movie", id: 693134 })).toBe(
    "https://vidsrc.buzz/embed/movie/693134?autoplay=false",
  );
  expect(vidsrcUrl({ type: "tv", id: 100088 }, { season: 1, number: 2 })).toBe(
    "https://vidsrc.buzz/embed/tv/100088/1/2?autoplay=false",
  );
});
it("rejects invalid IDs and incomplete episode selections", () => {
  expect(() => vidsrcUrl({ type: "movie", id: -1 })).toThrow();
  expect(() => vidsrcUrl({ type: "tv", id: 100088 })).toThrow();
  expect(() =>
    vidsrcUrl({ type: "tv", id: 100088 }, { season: 0, number: 1 }),
  ).toThrow();
});
