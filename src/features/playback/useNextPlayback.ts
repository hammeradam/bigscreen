import { useEffect, useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import {
  playbackKey,
  type Episode,
  type Media,
  type Source,
} from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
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
      const episodes = await queryClient.fetchQuery(
        seasonQuery(client, current.media, episode.season),
      );
      let next = episodes.find((e) => e.number === episode.number + 1);
      if (!next) {
        const nextSeason = current.media.seasons?.find(
          (s) => s.number === episode.season + 1,
        );
        if (nextSeason)
          next = (
            await queryClient.fetchQuery(
              seasonQuery(client, current.media, nextSeason.number),
            )
          )[0];
      }
      if (
        !next ||
        (next.airDate && new Date(next.airDate).getTime() > Date.now())
      )
        return;
      const source = await storage.source(playbackKey(current.media, next));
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
