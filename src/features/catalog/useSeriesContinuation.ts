import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Media, Progress } from "../../types";
import { mediaKey, playbackKey } from "../../types";
import { isWatched, latestProgress } from "../../lib/progress";
import { messageOf } from "../../lib/errors";
import type { CatalogClient } from "../../lib/tmdb";
import { seasonQuery } from "./queries";

export function useSeriesContinuation(
  client: CatalogClient,
  media: Media,
  progress: Progress[],
  enabled: boolean,
) {
  const latest = latestProgress(media, progress);
  const resume =
    latest?.episode && !isWatched(latest) ? latest.episode : undefined;
  const seasons = useMemo(
    () =>
      (media.seasons ?? [{ number: 1 }]).filter(
        (s) => !latest?.episode || s.number >= latest.episode.season,
      ),
    [media.seasons, latest],
  );
  const signature = `${client.scope}:${mediaKey(media)}:${seasons.map((s) => s.number).join()}:${progress
    .filter((p) => mediaKey(p.media) === mediaKey(media))
    .map((p) => `${p.key}:${p.updatedAt}:${p.watched}`)
    .join()}`;
  const [scan, setScan] = useState({ signature, index: 0 });
  const index = scan.signature === signature ? scan.index : 0;
  const candidate = seasons[index];
  const result = useQuery({
    ...seasonQuery(client, media, candidate?.number ?? 1),
    enabled: enabled && media.type === "tv" && !resume && !!candidate,
  });
  const episode =
    resume ??
    result.data?.find(
      (episode) =>
        (!latest?.episode ||
          episode.season > latest.episode.season ||
          episode.number > latest.episode.number) &&
        !progress.some(
          (p) => p.key === playbackKey(media, episode) && isWatched(p),
        ) &&
        (!episode.airDate ||
          episode.airDate <= new Date().toISOString().slice(0, 10)),
    );
  const advance =
    enabled &&
    !resume &&
    !episode &&
    result.isSuccess &&
    index + 1 < seasons.length;
  useEffect(() => {
    if (advance) setScan({ signature, index: index + 1 });
  }, [advance, signature, index]);
  const failed = !episode && result.isError;
  return {
    episode,
    // A failed scan is not proof that the series has no next episode. Keep it
    // separate so Details can offer a retry instead of disabling Play forever.
    error: failed
      ? messageOf(result.error, "The next episode could not be loaded.")
      : "",
    failedSeason: failed ? candidate?.number : undefined,
    retry: () => void result.refetch(),
    busy:
      media.type === "tv" &&
      (!enabled ||
        (!resume &&
          !!candidate &&
          (result.isPending || (!episode && result.isFetching) || advance))),
  };
}
