import type { Episode, Media } from "../types";

export function vidsrcUrl(
  media: Pick<Media, "id" | "type">,
  episode?: Pick<Episode, "season" | "number">,
) {
  if (!Number.isSafeInteger(media.id) || media.id <= 0)
    throw new Error("A valid TMDB title ID is required.");
  if (media.type === "movie")
    return `https://vidsrc.buzz/embed/movie/${media.id}?autoplay=false`;
  if (
    !episode ||
    !Number.isSafeInteger(episode.season) ||
    !Number.isSafeInteger(episode.number) ||
    episode.season < 1 ||
    episode.number < 1
  )
    throw new Error("Choose an episode before opening the external player.");
  return `https://vidsrc.buzz/embed/tv/${media.id}/${episode.season}/${episode.number}?autoplay=false`;
}
