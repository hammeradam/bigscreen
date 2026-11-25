import { useQuery } from "@tanstack/react-query";
import type { Episode, Media } from "../../types";
import {
  fetchEpisodeSegments,
  emptyEpisodeSegments,
} from "../../lib/introSegments";
export function useEpisodeSegments(
  media: Media,
  episode: Episode | undefined,
  duration: number,
) {
  const season = episode?.season;
  const episodeNumber = episode?.number;
  const tmdbId = media.id;
  const enabled =
    media.type === "tv" &&
    !!episode &&
    Number.isFinite(duration) &&
    duration > 0;
  const result = useQuery({
    queryKey: ["episode-segments", tmdbId, season, episodeNumber, duration],
    enabled,
    queryFn: ({ signal }) =>
      season && episodeNumber
        ? fetchEpisodeSegments(
            {
              tmdbId,
              season,
              episode: episodeNumber,
              duration,
            },
            signal,
          )
        : emptyEpisodeSegments,
    staleTime: 6 * 60 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
  });
  return enabled ? (result.data ?? emptyEpisodeSegments) : emptyEpisodeSegments;
}
