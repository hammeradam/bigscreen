import type { Media, Episode } from "../types";

export const constructCinezoUrl = (
  media: Pick<Media, "id" | "type">,
  episode?: Pick<Episode, "season" | "number">,
): string => {
  if (episode) {
    // For TV episodes
    return `https://www.cinezo.st/watch/tv/${media.id}/season/${episode.season}/episode/${episode.number}`;
  } else {
    // For movies
    return `https://www.cinezo.st/watch/movie/${media.id}`;
  }
};
