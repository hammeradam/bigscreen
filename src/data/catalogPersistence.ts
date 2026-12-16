import { hashKey, type DehydratedState } from "@tanstack/react-query";
import type {
  PersistedClient,
  Persister,
} from "@tanstack/react-query-persist-client";
import { z } from "zod";
import { storage } from "../lib/storage";
import { mediaSchema, episodeSchema, movieCollectionSchema } from "./schemas";
export const catalogPersistenceAge = 60 * 60 * 1000;
export const catalogPersistenceBuster = "catalog-v2";
const prefix = [
  z.literal("catalog"),
  z.string().min(1),
  z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/),
] as const;
const type = z.enum(["movie", "tv"]);
const id = z.number().int().positive();
const keySchema = z.union([
  z.tuple([...prefix, z.literal("home")]),
  z.tuple([...prefix, z.literal("search"), z.string().max(100)]),
  z.tuple([...prefix, z.literal("genres"), type]),
  z.tuple([...prefix, z.literal("details"), type, id]),
  z.tuple([...prefix, z.literal("logo"), type, id]),
  z.tuple([...prefix, z.literal("season"), id, id]),
  z.tuple([...prefix, z.literal("collection"), id]),
  z.tuple([
    ...prefix,
    z.literal("browse"),
    type,
    z.number().int().nonnegative().nullable(),
    z.enum(["popular", "newest", "oldest", "rating"]),
  ]),
]);
const envelope = z.object({
  timestamp: z.number().finite().nonnegative(),
  buster: z.literal(catalogPersistenceBuster),
  clientState: z.object({ queries: z.array(z.unknown()) }),
});
const querySchema = z.object({
  queryKey: keySchema,
  state: z.object({
    data: z.unknown(),
    dataUpdatedAt: z.number().finite().nonnegative(),
    status: z.literal("success"),
  }),
});
const page = z.object({ items: z.array(mediaSchema), more: z.boolean() });
const browseData = z
  .object({ pages: z.array(page), pageParams: z.array(id) })
  .refine(
    (value) =>
      value.pages.length === value.pageParams.length &&
      value.pageParams.every((number, index) => number === index + 1),
  );
const payloads = {
  home: z.object({ movies: z.array(mediaSchema), tv: z.array(mediaSchema) }),
  search: z.array(mediaSchema),
  genres: z.array(z.object({ id: z.number().int(), name: z.string() })),
  details: mediaSchema,
  collection: movieCollectionSchema,
  logo: z.string().nullable(),
  season: z.array(episodeSchema),
  browse: browseData,
};
/** Rebuild checked query state; never hydrate persisted errors, mutations or metadata. */
export function boundPersistedCatalog(
  value: unknown,
  scope: string,
  now = Date.now(),
): PersistedClient | undefined {
  const decoded = envelope.safeParse(value);
  if (!decoded.success || now - decoded.data.timestamp > catalogPersistenceAge)
    return;
  const queries: DehydratedState["queries"] = [];
  const bounded: PersistedClient = {
    timestamp: decoded.data.timestamp,
    buster: catalogPersistenceBuster,
    clientState: { mutations: [], queries },
  };
  const limit = 5 * 1024 * 1024;
  const encoder = new TextEncoder();
  const size = (value: unknown) => {
    const json = JSON.stringify(value);
    return !json || json.length > limit
      ? Infinity
      : encoder.encode(json).byteLength;
  };
  let bytes = size(bounded);
  const candidates = decoded.data.clientState.queries
    .flatMap((raw) => {
      const query = querySchema.safeParse(raw);
      return query.success &&
        query.data.queryKey[1] === scope &&
        now - query.data.state.dataUpdatedAt <= catalogPersistenceAge
        ? [query.data]
        : [];
    })
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .slice(0, 200);
  for (const query of candidates) {
    try {
      if (size(query.state.data) > limit) continue;
      const data = payloads[query.queryKey[3]].safeParse(query.state.data);
      if (!data.success) continue;
      const entry: DehydratedState["queries"][number] = {
        dehydratedAt: decoded.data.timestamp,
        queryKey: query.queryKey,
        queryHash: hashKey(query.queryKey),
        state: {
          data: data.data,
          dataUpdatedAt: query.state.dataUpdatedAt,
          dataUpdateCount: 1,
          error: null,
          errorUpdateCount: 0,
          errorUpdatedAt: 0,
          fetchFailureCount: 0,
          fetchFailureReason: null,
          fetchMeta: null,
          isInvalidated: false,
          status: "success",
          fetchStatus: "idle",
        },
      };
      const entryBytes = size(entry) + 1;
      if (bytes + entryBytes > limit) continue;
      queries.push(entry);
      bytes += entryBytes;
    } catch {
      /* Cyclic or otherwise unserializable metadata is disposable. */
    }
  }
  return bounded;
}
export function createCatalogPersister(
  repo: Pick<
    typeof storage,
    | "catalogScope"
    | "cache"
    | "pruneLegacyCache"
    | "setCatalogSnapshot"
    | "clearDisposable"
  > = storage,
): Persister & { flush: () => Promise<void> } {
  let latest: PersistedClient | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let writing = Promise.resolve();
  const flush = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    const snapshot = latest;
    latest = undefined;
    const operation = generation;
    if (snapshot)
      writing = writing
        .catch(() => {})
        .then(async () => {
          if (operation !== generation) return;
          const scope = await repo.catalogScope();
          const bounded = boundPersistedCatalog(snapshot, scope);
          if (bounded && operation === generation)
            await repo.setCatalogSnapshot(
              scope,
              bounded,
              catalogPersistenceAge,
            );
        });
    return writing.catch(() => {
      /* Disposable metadata never blocks durable writes. */
    });
  };
  return {
    flush,
    persistClient(snapshot) {
      latest = snapshot;
      if (timer === undefined)
        timer = setTimeout(() => {
          timer = undefined;
          void flush();
        }, 1000);
    },
    async restoreClient() {
      try {
        const scope = await repo.catalogScope();
        const cached = await repo.cache("catalog-query-client");
        await repo.pruneLegacyCache();
        const restored =
          cached && cached.expires > Date.now()
            ? boundPersistedCatalog(cached.value, scope)
            : undefined;
        if (restored) {
          try {
            await repo.setCatalogSnapshot(
              scope,
              restored,
              catalogPersistenceAge,
            );
          } catch {
            /* Restore remains useful when persistence is unavailable. */
          }
          return restored;
        }
        if (cached) await repo.clearDisposable();
      } catch {
        /* Online queries still work if disposable storage is unavailable. */
      }
      return undefined;
    },
    removeClient() {
      generation++;
      latest = undefined;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      writing = writing.catch(() => {}).then(() => repo.clearDisposable());
      return writing;
    },
  };
}
