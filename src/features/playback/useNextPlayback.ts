import { useEffect, useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import {
  playbackKey,
  type Episode,
  type Media,
  type Source,
} from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
import { airedNextEpisode, nextSeasonNumber } from "../../lib/nextEpisode";
import { seasonQuery } from "../catalog/queries";
import { storage } from "../../lib/storage";
export type NativePlayback = {
  provider: "native";
  media: Media;
  episode?: Episode;
  source: Source;
  restart: boolean;
};
export function useNextPlayback(
  playback: NativePlayback | undefined,
  client: CatalogClient,
  queryClient: QueryClient,
) {
  const [nextPlayback, setNextPlayback] = useState<NativePlayback>();
  useEffect(() => {
    let active = true;
    setNextPlayback(undefined);
    if (!playback?.episode) return;
    const current = playback;
    void (async () => {
      const episode = current.episode!;
      const currentSeason = await queryClient.fetchQuery(
        seasonQuery(client, current.media, episode.season),
      );
      // Reuse the provider path's rules: only look at another season when this
      // one has no following episode, and let the shared helper choose it.
      const sameSeasonFollows = currentSeason.some(
        (item) => item.number > episode.number,
      );
      const following = nextSeasonNumber(current.media, episode.season);
      const nextSeason =
        !sameSeasonFollows && following !== null
          ? await queryClient.fetchQuery(
              seasonQuery(client, current.media, following),
            )
          : undefined;
      const target = airedNextEpisode({
        media: current.media,
        episode,
        currentSeason,
        nextSeason,
      });
      if (!target) return;
      const next = (
        target.season === episode.season ? currentSeason : nextSeason
      )?.find((item) => item.number === target.episode);
      if (!next) return;
      const source =
        current.source.playlist || current.source.dash || current.source.hls
          ? { key: playbackKey(current.media, next), url: "" }
          : await storage.source(playbackKey(current.media, next));
      if (source && active)
        setNextPlayback({
          provider: "native",
          media: current.media,
          episode: next,
          source,
          restart: false,
        });
    })().catch(() => {
      /* A missing next episode never interrupts current playback. */
    });
    return () => {
      active = false;
    };
  }, [playback, client, queryClient]);
  return nextPlayback;
}
