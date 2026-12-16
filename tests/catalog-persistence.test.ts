import { afterEach, expect, it } from "vitest";
import { dehydrate, QueryClient } from "@tanstack/react-query";
import {
  boundPersistedCatalog,
  createCatalogPersister,
} from "../src/data/catalogPersistence";
import { catalog } from "./fixtures/catalog";
const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));
function snapshot(count = 1) {
  const client = new QueryClient();
  clients.push(client);
  for (let id = 1; id <= count; id++)
    client.setQueryData(
      ["catalog", "scope", "en-US", "details", "movie", id],
      { ...catalog[0], id, type: "movie" },
      { updatedAt: id },
    );
  return {
    client,
    persisted: {
      timestamp: 1000,
      buster: "catalog-v2",
      clientState: dehydrate(client),
    },
  };
}
it("bounds persisted metadata to the newest 200 queries without changing live results", () => {
  const { client, persisted } = snapshot(205);
  const result = boundPersistedCatalog(persisted, "scope", 1000)!;
  expect(result.clientState.queries).toHaveLength(200);
  expect(result.clientState.queries.some((q) => q.queryKey[5] === 1)).toBe(
    false,
  );
  expect(result.clientState.queries.some((q) => q.queryKey[5] === 205)).toBe(
    true,
  );
  expect(client.getQueryCache().getAll()).toHaveLength(205);
});
it("drops oversized metadata and excludes durable library records", () => {
  const { client } = snapshot(0);
  client.setQueryData(["catalog", "scope", "en-US", "details", "movie", 1], {
    ...catalog[0],
    overview: "x".repeat(5 * 1024 * 1024),
  });
  client.setQueryData(["library", "saved"], [catalog[0]]);
  const persisted = {
    timestamp: 1000,
    buster: "catalog-v2",
    clientState: dehydrate(client),
  };
  expect(
    boundPersistedCatalog(persisted, "scope", 1000)!.clientState.queries,
  ).toEqual([]);
  expect(client.getQueryData(["library", "saved"])).toEqual([catalog[0]]);
});
it("rejects expired or incompatible snapshots and filters damaged or foreign-scope entries", () => {
  const { persisted } = snapshot();
  expect(
    boundPersistedCatalog(persisted, "scope", 1000 + 60 * 60 * 1000 + 1),
  ).toBeUndefined();
  expect(
    boundPersistedCatalog({ ...persisted, buster: "old" }, "scope", 1000),
  ).toBeUndefined();
  expect(
    boundPersistedCatalog(persisted, "different", 1000)!.clientState.queries,
  ).toEqual([]);
  persisted.clientState.queries[0].state.data = { id: null };
  expect(
    boundPersistedCatalog(persisted, "scope", 1000)!.clientState.queries,
  ).toEqual([]);
});
it("strips unrecognized metadata fields and never restores mutations", () => {
  const { persisted } = snapshot();
  persisted.clientState.queries[0].state.data = {
    ...catalog[0],
    Authorization: "Bearer secret",
  };
  const result = boundPersistedCatalog(persisted, "scope", 1000)!;
  expect(JSON.stringify(result)).not.toContain("Bearer secret");
  expect(result.clientState.mutations).toEqual([]);
});

it("persists title logo lookups alongside other catalog queries", () => {
  const client = new QueryClient();
  clients.push(client);
  client.setQueryData(
    ["catalog", "scope", "en-US", "logo", "movie", 693134],
    "/dune-logo.png",
  );
  client.setQueryData(
    ["catalog", "scope", "en-US", "logo", "tv", 100088],
    null,
  );
  const result = boundPersistedCatalog(
    {
      timestamp: 1000,
      buster: "catalog-v2",
      clientState: dehydrate(client),
    },
    "scope",
    1000,
  )!;
  expect(
    result.clientState.queries.map((query) => query.state.data).sort(),
  ).toEqual([null, "/dune-logo.png"].sort());
});

it("coalesces pending snapshots and removal waits for an active write", async () => {
  const { persisted } = snapshot();
  persisted.timestamp = Date.now();
  persisted.clientState.queries[0].state.dataUpdatedAt = Date.now();
  let cached: { value: unknown; expires: number } | undefined;
  let release!: () => void;
  let started!: () => void;
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writes = 0;
  const persister = createCatalogPersister({
    catalogScope: async () => "scope",
    cache: async () => cached,
    pruneLegacyCache: async () => {},
    setCatalogSnapshot: async (_scope, value, ttl) => {
      writes++;
      started();
      await gate;
      cached = { value, expires: Date.now() + ttl };
    },
    clearDisposable: async () => {
      cached = undefined;
    },
  });
  persister.persistClient(persisted);
  persister.persistClient(persisted);
  const writing = persister.flush();
  await entered;
  const removing = persister.removeClient();
  release();
  await Promise.all([writing, removing]);
  expect(writes).toBe(1);
  expect(cached).toBeUndefined();
});
