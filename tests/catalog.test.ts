import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CatalogClient } from "../src/lib/tmdb";
import { defaults } from "../src/types";

beforeEach(() => {
  vi.stubGlobal("window", { setTimeout, clearTimeout, dispatchEvent: vi.fn() });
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

it("rejects malformed successful pages before announcing success", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ results: "invalid", total_pages: 1 })),
      ),
  );
  await expect(
    new CatalogClient({ ...defaults, token: "test" }).discover("movie"),
  ).rejects.toThrow();
  const events = vi
    .mocked(window.dispatchEvent)
    .mock.calls.map(([event]) => event.type);
  expect(events).not.toContain("catalog-success");
});
it("normalizes invalid optional numbers before exposing a title", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            { id: 2, title: "Safe title", vote_average: "bad", runtime: -5 },
          ],
          total_pages: 1,
        }),
      ),
    ),
  );
  const { items } = await new CatalogClient({
    ...defaults,
    token: "test",
  }).discover("movie");
  expect(items[0].rating).toBeUndefined();
  expect(items[0].runtime).toBeUndefined();
});
it("ignores malformed optional credits without losing a valid catalog title", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              id: 2,
              title: "Still browseable",
              credits: { crew: [{ job: "Director" }] },
            },
          ],
          total_pages: 1,
        }),
      ),
    ),
  );
  const { items } = await new CatalogClient({
    ...defaults,
    token: "test",
  }).discover("movie");
  expect(items[0].title).toBe("Still browseable");
});

function searchFetcher(response: Response) {
  return vi.fn(async (input: string) => {
    const type = new URL(input).pathname.split("/").pop();
    const data = await response.clone().json();
    return new Response(
      JSON.stringify({
        ...data,
        results: data.results.filter(
          (r: { media_type: string }) => r.media_type === type,
        ),
      }),
    );
  });
}

it("ranks movie and TV search matches by popularity rather than API order or rating", async () => {
  const fetcher = searchFetcher(
    new Response(
      JSON.stringify({
        results: [
          {
            id: 1,
            media_type: "movie",
            title: "Obscure match",
            popularity: 1.2,
            vote_average: 9,
          },
          {
            id: 2,
            media_type: "person",
            name: "Popular person",
            popularity: 999,
          },
          {
            id: 3,
            media_type: "tv",
            name: "Popular show",
            popularity: 80,
            vote_average: 6,
          },
          {
            id: 4,
            media_type: "movie",
            title: "Popular movie",
            popularity: 120,
            vote_average: 7,
          },
          { id: 5, media_type: "movie", title: "Tied movie", popularity: 80 },
        ],
        total_pages: 2,
      }),
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  const results = await new CatalogClient({
    ...defaults,
    token: "test",
  }).search("match");
  expect(results.map((item) => item.id)).toEqual([4, 5, 3, 1]);
  const url = new URL(fetcher.mock.calls[0][0]);
  expect(url.pathname).toBe("/3/search/movie");
  expect(url.searchParams.get("query")).toBe("match");
  expect(url.searchParams.has("sort_by")).toBe(false);
});

it("keeps search matches with absent or invalid popularity after scored matches", async () => {
  vi.stubGlobal(
    "fetch",
    searchFetcher(
      new Response(
        JSON.stringify({
          results: [
            { id: 1, media_type: "movie", title: "Missing" },
            { id: 2, media_type: "tv", name: "Null", popularity: null },
            {
              id: 3,
              media_type: "movie",
              title: "Invalid",
              popularity: "1000",
            },
            { id: 4, media_type: "movie", title: "Negative", popularity: -1 },
            { id: 5, media_type: "movie", title: "Zero", popularity: 0 },
            { id: 6, media_type: "tv", name: "Scored", popularity: 0.1 },
          ],
        }),
      ),
    ),
  );
  const results = await new CatalogClient({
    ...defaults,
    token: "test",
  }).search("match");
  expect(results.map((item) => item.id)).toEqual([6, 1, 3, 4, 5, 2]);
});

it("finds popular prefix matches beyond the first page without paging indefinitely", async () => {
  const requested: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      const page = Number(url.searchParams.get("page") || 1);
      requested.push(`${url.pathname}:${page}`);
      const movie = url.pathname.endsWith("/movie");
      return new Response(
        JSON.stringify({
          total_pages: movie ? 900 : 1,
          results:
            movie && page === 4
              ? [{ id: 652, title: "Troy", popularity: 50 }]
              : [
                  {
                    id: 100 + page,
                    title: "Tro",
                    name: "Trò Đời",
                    media_type: "tv",
                    popularity: 0.1,
                  },
                ],
        }),
      );
    }),
  );
  const results = await new CatalogClient({
    ...defaults,
    token: "test",
  }).search("tro");
  expect(results[0]).toMatchObject({ id: 652, title: "Troy", type: "movie" });
  expect(requested).toHaveLength(6);
  expect(requested).not.toContain("/3/search/movie:6");
  expect(new Set(results.map((r) => `${r.type}:${r.id}`)).size).toBe(
    results.length,
  );
});

it.each(["movie", "tv"] as const)(
  "keeps ordered %s cast portraits and characters, tolerates missing optional fields and persists them",
  async (type) => {
    const { mediaSchema } = await import("../src/data/schemas");
    const { catalog } = await import("./fixtures/catalog");
    const cast = Array.from({ length: 14 }, (_, index) => ({
      name: `Actor ${index}`,
      character: index === 1 ? null : `Character ${index}`,
      profile_path: index === 1 ? null : `/actor-${index}.jpg`,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: 2,
            title: "Cast example",
            credits: { cast },
          }),
        ),
      ),
    );
    const result = await new CatalogClient({
      ...defaults,
      token: "test",
    }).details({ ...catalog[0], id: 2, type });
    expect(result.castMembers).toHaveLength(12);
    expect(result.castMembers?.[0]).toEqual({
      name: "Actor 0",
      character: "Character 0",
      profile: "/actor-0.jpg",
    });
    expect(result.castMembers?.[1]).toEqual({
      name: "Actor 1",
      character: undefined,
      profile: null,
    });
    expect(
      mediaSchema.parse(JSON.parse(JSON.stringify(result))).castMembers,
    ).toEqual(result.castMembers);
    expect(
      mediaSchema.parse({ ...catalog[0], cast: ["Legacy actor"] }).cast,
    ).toEqual(["Legacy actor"]);
  },
);
