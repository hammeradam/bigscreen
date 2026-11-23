import { queryOptions } from "@tanstack/react-query";
import { storage } from "../../lib/storage";
export { subscribeEpisodeHistory } from "../../data/historyEvents";
export const episodeHistoryKey = ["library", "episode-history"] as const;
export const episodeHistoryQuery = () =>
  queryOptions({
    queryKey: episodeHistoryKey,
    queryFn: () => storage.episodeHistory(),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
