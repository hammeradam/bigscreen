import { afterEach, expect, it, vi } from "vitest";
import {
  InfiniteQueryObserver,
  QueryObserver,
  type QueryClient,
} from "@tanstack/react-query";
import { createAppQueryClient } from "../src/data/queryClient";
import { browseQuery, seasonQuery } from "../src/features/catalog/queries";
import { CatalogClient } from "../src/lib/tmdb";
import { defaults } from "../src/types";
import { catalog } from "./fixtures/catalog";
const clients: QueryClient[] = [];
afterEach(() => {
  clients.splice(0).forEach((client) => client.clear());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("preserves loaded browse pages and does not refetch on Back after 61 minutes", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", {
    setTimeout,
    clearTimeout,
    dispatchEvent: () => true,
  });
  const fetcher = vi.fn(
    async () => new Response(JSON.stringify({ results: [], total_pages: 1 })),
  );
  vi.stubGlobal("fetch", fetcher);
  const client = createAppQueryClient();
  clients.push(client);
  const options = browseQuery(
    new CatalogClient({ ...defaults, token: "test" }, "scope"),
    "movie",
    {},
  );
  const loaded = await client.fetchInfiniteQuery(options);
  const first = new InfiniteQueryObserver(client, options);
  first.subscribe(() => {})();
  await vi.advanceTimersByTimeAsync(61 * 60 * 1000);
  const restored = new InfiniteQueryObserver(client, options);
  const stop = restored.subscribe(() => {});
  expect(restored.getCurrentResult().data).toEqual(loaded);
  expect(fetcher).toHaveBeenCalledTimes(1);
  stop();
});
it("keeps a shared season fetch alive when one of its consumers leaves", async () => {
  vi.stubGlobal("window", {
    setTimeout,
    clearTimeout,
    dispatchEvent: () => true,
  });
  let finish!: (response: Response) => void;
  let signal: AbortSignal | undefined;
  const fetcher = vi.fn((_url: string, options: RequestInit) => {
    signal = options.signal as AbortSignal;
    return new Promise<Response>((resolve) => {
      finish = resolve;
    });
  });
  vi.stubGlobal("fetch", fetcher);
  const client = createAppQueryClient();
  clients.push(client);
  const options = seasonQuery(
    new CatalogClient({ ...defaults, token: "test" }, "scope"),
    { ...catalog[0], type: "tv" },
    1,
  );
  const selected = new QueryObserver(client, options);
  const continuation = new QueryObserver(client, options);
  const stopSelected = selected.subscribe(() => {});
  const stopContinuation = continuation.subscribe(() => {});
  expect(fetcher).toHaveBeenCalledTimes(1);
  stopSelected();
  expect(signal?.aborted).toBe(false);
  finish(new Response(JSON.stringify({ episodes: [] })));
  expect(await client.ensureQueryData(options)).toEqual([]);
  stopContinuation();
});
