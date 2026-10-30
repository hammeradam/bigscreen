import type { Episode, Media } from "../types";
const key = "cinesphere-player-return";

export function rememberPlayerDetails(media: Media, episode?: Episode) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ media, season: episode?.season }),
    );
  } catch {
    // Playback can still open if this device has disabled session storage.
  }
}

export function consumePlayerDetails():
  { media: Media; season?: number } | undefined {
  const url = new URL(location.href);
  const returning = url.searchParams.get("playerReturn") === "1";
  if (returning) {
    url.searchParams.delete("playerReturn");
    history.replaceState(null, "", url);
  }
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!returning || !raw) return;
    const value = JSON.parse(raw);
    const media = value?.media;
    if (
      !media ||
      !Number.isSafeInteger(media.id) ||
      media.id <= 0 ||
      !["movie", "tv"].includes(media.type) ||
      typeof media.title !== "string" ||
      typeof media.overview !== "string" ||
      typeof media.year !== "string" ||
      !Array.isArray(media.genres) ||
      !media.genres.every((genre: unknown) => typeof genre === "string")
    )
      return;
    return {
      // Restore only checked fields; details refetches optional catalog metadata.
      media: {
        id: media.id,
        type: media.type,
        title: media.title,
        overview: media.overview,
        year: media.year,
        genres: media.genres,
        poster: typeof media.poster === "string" ? media.poster : null,
        backdrop: typeof media.backdrop === "string" ? media.backdrop : null,
      },
      season:
        Number.isSafeInteger(value.season) && value.season > 0
          ? value.season
          : undefined,
    };
  } catch {
    return;
  }
}
