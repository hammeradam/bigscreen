import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CatalogClient } from "../src/lib/tmdb";
import { storage } from "../src/lib/storage";
import { defaults } from "../src/types";

beforeEach(() => {
  vi.stubGlobal("window", { setTimeout, clearTimeout, dispatchEvent: vi.fn() });
  vi.spyOn(storage, "cache").mockResolvedValue(undefined);
  vi.spyOn(storage, "setCache").mockResolvedValue();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ["movie", "newest", "primary_release_date.desc"],
  ["movie", "oldest", "primary_release_date.asc"],
  ["tv", "newest", "first_air_date.desc"],
  ["tv", "oldest", "first_air_date.asc"],
  ["movie", "rating", "vote_average.desc"],
  ["tv", "popular", "popularity.desc"],
] as const)(
  "sends %s %s sorting and the selected genre on every page",
  async (type, sort, expected) => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ results: [], total_pages: 3 })),
      );
    vi.stubGlobal("fetch", fetcher);
    const client = new CatalogClient({
      ...defaults,
      token: "test",
      language: "hu-HU",
    });
    expect((await client.discover(type, 2, { genre: 18, sort })).more).toBe(
      true,
    );
    const url = new URL(fetcher.mock.calls[0][0]);
    expect(url.pathname).toBe(`/3/discover/${type}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      language: "hu-HU",
      page: "2",
      sort_by: expected,
      include_adult: "false",
      with_genres: "18",
    });
  },
);
it("loads the localized type-specific genre list independently of discovery", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      new Response(
        JSON.stringify({ genres: [{ id: 99, name: "Dokumentum" }] }),
      ),
    );
  vi.stubGlobal("fetch", fetcher);
  const client = new CatalogClient({
    ...defaults,
    token: "test",
    language: "hu-HU",
  });
  expect(await client.genres("tv")).toEqual([{ id: 99, name: "Dokumentum" }]);
  expect(fetcher.mock.calls[0][0]).toBe(
    "https://api.themoviedb.org/3/genre/tv/list?language=hu-HU",
  );
});
it("stops pagination at the last accessible TMDB page", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ results: [], total_pages: 900 })),
      ),
  );
  expect(
    (
      await new CatalogClient({ ...defaults, token: "test" }).discover(
        "movie",
        500,
      )
    ).more,
  ).toBe(false);
});
it("requires a connection instead of providing a fixed catalog", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const client = new CatalogClient(defaults);
  await expect(client.home()).rejects.toThrow("Connect your TMDB account");
  await expect(client.search("Dune")).rejects.toThrow(
    "Connect your TMDB account",
  );
  await expect(client.discover("movie")).rejects.toThrow(
    "Connect your TMDB account",
  );
  expect(fetcher).not.toHaveBeenCalled();
});
