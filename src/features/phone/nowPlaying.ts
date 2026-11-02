import { image } from "../../lib/tmdb";
import type { Episode, Media } from "../../types";
import type { NowPlaying } from "../../platform/directProtocol";

// The DOM-scraped phone state is built outside React, so the app publishes the
// native player's display metadata into this module-level slot.
let current: NowPlaying | null = null;

export function publishNowPlaying(value: NowPlaying | null) {
  current = value;
}

export function currentNowPlaying(): NowPlaying | null {
  return current;
}

// The host rejects the whole /tv/state report when these values exceed its
// bounds, so clamp titles and drop a series card without a valid episode.
export function nativeNowPlaying(
  media: Media,
  episode: Episode | undefined,
  hasNext: boolean,
): NowPlaying | null {
  let season: number | null = null;
  let number: number | null = null;
  if (media.type === "tv") {
    if (
      !episode ||
      !Number.isInteger(episode.season) ||
      episode.season < 1 ||
      episode.season > 1000 ||
      !Number.isInteger(episode.number) ||
      episode.number < 1 ||
      episode.number > 1000
    )
      return null;
    season = episode.season;
    number = episode.number;
  }
  return {
    title: media.title.slice(0, 160),
    poster: image(media.poster, "w342") ?? null,
    type: media.type,
    season,
    episode: number,
    episodeTitle:
      media.type === "tv" ? (episode?.title.slice(0, 160) ?? null) : null,
    hasNext,
  };
}
