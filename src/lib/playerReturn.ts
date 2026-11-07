import type { Episode, Media } from "../types";
const key = "cinesphere-player-return";
export type NextTarget = { id: number; season: number; episode: number };
const nextPattern = /^tv:([1-9]\d*):([1-9]\d*):([1-9]\d*)$/;
export function parseNextTarget(value: string | null): NextTarget | null {
  const match = nextPattern.exec(value ?? "");
  if (!match) return null;
  const id = Number(match[1]);
  const season = Number(match[2]);
  const episode = Number(match[3]);
  if (
    !Number.isSafeInteger(id) ||
    id > 1e9 ||
    !Number.isSafeInteger(season) ||
    season > 1000 ||
    !Number.isSafeInteger(episode) ||
    episode > 1000
  )
    return null;
  return { id, season, episode };
}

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
  | {
      media?: Media;
      season?: number;
      next?: NextTarget;
      cast?: ReturnType<typeof parseCastTarget>;
    }
  | undefined {
  const url = new URL(location.href);
  const returning = url.searchParams.get("playerReturn") === "1";
  const cast = returning
    ? parseCastTarget(url.searchParams.get("cast"))
    : undefined;
  const next = returning ? parseNextTarget(url.searchParams.get("next")) : null;
  if (returning) {
    url.searchParams.delete("playerReturn");
    url.searchParams.delete("next");
    url.searchParams.delete("cast");
    history.replaceState(null, "", url);
  }
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!returning) return;
    if (!raw) return next ? { next, cast } : cast ? { cast } : undefined;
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
      return next ? { next, cast } : cast ? { cast } : undefined;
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
      ...(next ? { next } : {}),
      ...(cast ? { cast } : {}),
    };
  } catch {
    return returning && next ? { next, cast } : cast ? { cast } : undefined;
  }
}

export function parseCastTarget(value: string | null):
  | {
      id: number;
      type: "cast";
      action: "play" | "open";
      titleType: "movie" | "tv";
      titleId: number;
      season?: number;
      episode?: number;
      restart?: boolean;
    }
  | undefined {
  const m =
    /^(play|open):(movie|tv):([1-9]\d*):(\d+):(\d+)(?::(resume|restart))?$/.exec(
      value ?? "",
    );
  if (!m) return;
  const [, action, titleType] = m;
  const [titleId, season, episode] = m.slice(3, 6).map(Number);
  if (
    !Number.isSafeInteger(titleId) ||
    titleId > 1e9 ||
    season > 1000 ||
    episode > 1000 ||
    (titleType === "movie" && (season || episode)) ||
    (titleType === "tv" && action === "play" && (!season || !episode))
  )
    return;
  return {
    ...(m[6] ? { restart: m[6] === "restart" } : {}),
    id: 0,
    type: "cast",
    action: action as "play" | "open",
    titleType: titleType as "movie" | "tv",
    titleId,
    ...(season ? { season } : {}),
    ...(episode ? { episode } : {}),
  };
}
