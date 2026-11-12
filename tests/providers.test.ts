import { expect, it } from "vitest";
import { vidsrcUrl, webProviderUrl } from "../src/lib/providers";
it("builds documented movie and episode embeds using TMDB IDs", () => {
  expect(vidsrcUrl({ type: "movie", id: 693134 })).toBe(
    "https://vidsrc.buzz/embed/movie/693134?autoplay=true",
  );
  expect(vidsrcUrl({ type: "tv", id: 100088 }, { season: 1, number: 2 })).toBe(
    "https://vidsrc.buzz/embed/tv/100088/1/2?autoplay=true",
  );
});
it("rejects invalid IDs and incomplete episode selections", () => {
  expect(() => vidsrcUrl({ type: "movie", id: -1 })).toThrow();
  expect(() => vidsrcUrl({ type: "tv", id: 100088 })).toThrow();
  expect(() =>
    vidsrcUrl({ type: "tv", id: 100088 }, { season: 0, number: 1 }),
  ).toThrow();
});

it("opens movie and episode embeds at the saved timestamp", () => {
  expect(vidsrcUrl({ type: "movie", id: 693134 }, undefined, 125.9)).toBe(
    "https://vidsrc.buzz/embed/movie/693134?autoplay=true&startAt=125",
  );
  expect(
    vidsrcUrl({ type: "tv", id: 100088 }, { season: 1, number: 2 }, 300),
  ).toBe("https://vidsrc.buzz/embed/tv/100088/1/2?autoplay=true&startAt=300");
  expect(() =>
    vidsrcUrl({ type: "movie", id: 1 }, undefined, Infinity),
  ).toThrow();
  expect(() => vidsrcUrl({ type: "movie", id: 1 }, undefined, -1)).toThrow();
});

for (const [provider, origin, prefix, autoplay] of [
  ["vidlink", "https://vidlink.pro", "", "autoplay=true"],
] as const) {
  it(`${provider} uses documented movie/episode routes and resume`, () => {
    expect(
      webProviderUrl(provider, { type: "movie", id: 693134 }, undefined, 125.9),
    ).toBe(`${origin}${prefix}/movie/693134?${autoplay}&startAt=125`);
    expect(
      webProviderUrl(
        provider,
        { type: "tv", id: 1399 },
        { season: 1, number: 2 },
        0,
        true,
      ),
    ).toBe(`${origin}${prefix}/tv/1399/1/2?${autoplay}&startAt=0`);
    expect(() => webProviderUrl(provider, { type: "tv", id: 1399 })).toThrow();
    expect(() => webProviderUrl(provider, { type: "movie", id: 0 })).toThrow();
    expect(() =>
      webProviderUrl(provider, { type: "movie", id: 1 }, undefined, NaN),
    ).toThrow();
  });
}
