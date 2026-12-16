import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dehydrate, QueryClient } from "@tanstack/react-query";
import { CatalogClient } from "../src/lib/tmdb";
import { defaults } from "../src/types";
import { mediaSchema } from "../src/data/schemas";
import { boundPersistedCatalog } from "../src/data/catalogPersistence";
import { catalog } from "./fixtures/catalog";

beforeEach(() => {
  vi.stubGlobal("window", { setTimeout, clearTimeout, dispatchEvent: vi.fn() });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([null, { id: 10, name: "Dune Collection" }, { id: "bad" }])(
  "reads optional movie collection metadata without breaking legacy media: %j",
  async (collection) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(
        () =>
          new Response(
            JSON.stringify({
              id: 693134,
              title: "Dune: Part Two",
              belongs_to_collection: collection,
            }),
          ),
      ),
    );
    const client = new CatalogClient({ ...defaults, token: "test" });
    const movie = await client.details(catalog[0]);
    const expected =
      collection && typeof collection.id === "number" ? collection : undefined;
    expect(movie.collection).toEqual(expected);
    expect(mediaSchema.parse(movie).collection).toEqual(expected);
    expect(mediaSchema.parse(catalog[0]).collection).toBeUndefined();
    expect(
      (await client.details({ ...catalog[0], type: "tv" })).collection,
    ).toBeUndefined();
  },
);

it("sorts collection movies by full release date, deduplicates them and places undated films last", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        id: 10,
        name: "Collection",
        parts: [
          { id: 3, title: "Undated", release_date: "" },
          { id: 2, title: "December", release_date: "2021-12-01" },
          { id: 1, title: "January", release_date: "2021-01-01" },
          { id: 2, title: "Duplicate", release_date: "2021-12-01" },
        ],
      }),
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  const collection = await new CatalogClient({
    ...defaults,
    token: "test",
    language: "hu-HU",
  }).collection(10);
  expect(collection.items.map((movie) => movie.id)).toEqual([1, 2, 3]);
  expect(collection.items.every((movie) => movie.type === "movie")).toBe(true);
  expect(fetcher.mock.calls[0][0]).toBe(
    "https://api.themoviedb.org/3/collection/10?language=hu-HU",
  );
  expect(collection.items[2].poster).toBeNull();
  expect(collection.items[2].year).toBe("");
});

it("keeps collection failures local and supports cancellation", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify({ id: 10, name: "Broken", parts: "bad" })),
    );
  vi.stubGlobal("fetch", fetcher);
  const client = new CatalogClient({ ...defaults, token: "test" });
  await expect(client.collection(10)).rejects.toThrow("unreadable catalog");
  expect(window.dispatchEvent).not.toHaveBeenCalled();
  fetcher.mockClear();
  await expect(
    client.collection(10, { signal: AbortSignal.abort() }),
  ).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
});

it("persists collection query data and the details reference with scope validation", () => {
  const client = new QueryClient();
  const reference = { id: 10, name: "Collection" };
  client.setQueryData(
    ["catalog", "scope", "en-US", "details", "movie", 693134],
    { ...catalog[0], collection: reference },
    { updatedAt: 1000 },
  );
  client.setQueryData(
    ["catalog", "scope", "en-US", "collection", 10],
    { ...reference, items: [catalog[0]] },
    { updatedAt: 1000 },
  );
  const snapshot = {
    timestamp: 1000,
    buster: "catalog-v2",
    clientState: dehydrate(client),
  };
  const restored = boundPersistedCatalog(snapshot, "scope", 1000)!;
  expect(restored.clientState.queries).toHaveLength(2);
  expect(
    restored.clientState.queries.find((q) => q.queryKey[3] === "collection")
      ?.state.data,
  ).toEqual({ ...reference, items: [catalog[0]] });
  expect(
    boundPersistedCatalog(snapshot, "other-scope", 1000)?.clientState.queries,
  ).toEqual([]);
  client.clear();
});
