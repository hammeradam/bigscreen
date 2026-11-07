import type { Episode, Media } from "../types";

export function vidsrcUrl(
  media: Pick<Media, "id" | "type">,
  episode?: Pick<Episode, "season" | "number">,
  startAt = 0,
  restart = false,
) {
  if (!Number.isFinite(startAt) || startAt < 0)
    throw new Error("A valid playback timestamp is required.");
  const query = `?autoplay=true${startAt > 0 || restart ? `&startAt=${Math.floor(startAt)}` : ""}`;
  if (!Number.isSafeInteger(media.id) || media.id <= 0)
    throw new Error("A valid TMDB title ID is required.");
  if (media.type === "movie")
    return `https://vidsrc.buzz/embed/movie/${media.id}${query}`;
  if (
    !episode ||
    !Number.isSafeInteger(episode.season) ||
    !Number.isSafeInteger(episode.number) ||
    episode.season < 1 ||
    episode.number < 1
  )
    throw new Error("Choose an episode before opening the external player.");
  return `https://vidsrc.buzz/embed/tv/${media.id}/${episode.season}/${episode.number}${query}`;
}
