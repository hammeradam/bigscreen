import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { repositories } from "../src/data/repositories";
import {
  episodeHistoryQuery,
  subscribeEpisodeHistory,
} from "../src/features/shows/historyQueries";
import { catalog } from "./fixtures/catalog";
it("100 ordinary progress samples retain one history query without rescanning", async () => {
  const client = new QueryClient();
  const read = vi.spyOn(repositories, "episodeHistory");
  const refresh = () => {
    void client.invalidateQueries({ queryKey: episodeHistoryQuery().queryKey });
  };
  const stop = subscribeEpisodeHistory(refresh);
  try {
    await client.fetchQuery(episodeHistoryQuery());
    const changed = vi.fn();
    const unlisten = subscribeEpisodeHistory(changed);
    const entry = {
      key: "tv:765:1:1",
      media: { ...catalog[0], type: "tv" as const, id: 765 },
      episode: {
        id: 1,
        season: 1,
        number: 1,
        title: "One",
        overview: "",
        still: null,
      },
      seconds: 1,
      duration: 1000,
      updatedAt: 1,
    };
    for (let i = 1; i <= 100; i++) {
      await repositories.setProgress({ ...entry, seconds: i, updatedAt: i });
      await client.fetchQuery(episodeHistoryQuery());
    }
    expect(read).toHaveBeenCalledTimes(1);
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    expect(changed).not.toHaveBeenCalled();
    await repositories.setProgress({ ...entry, watched: true });
    expect(changed).toHaveBeenCalledTimes(1);
    await client.fetchQuery(episodeHistoryQuery());
    expect(read).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(episodeHistoryQuery().queryKey)).toEqual([
      expect.objectContaining({ watched: true }),
    ]);
    unlisten();
  } finally {
    stop();
    client.clear();
    read.mockRestore();
  }
});
