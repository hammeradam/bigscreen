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

export const providerNames = {
  native: "Native player",
  cinezo: "Cinezo",
  vidsrc: "VidSrc",
  vidlink: "VidLink",
  vidy: "Vidy",
} as const;

export const webProviders = ["cinezo", "vidsrc", "vidlink", "vidy"] as const;
export type WebProvider = (typeof webProviders)[number];
export const captureProviders = ["vidsrc", "vidlink", "vidy"] as const;
export type CaptureProvider = (typeof captureProviders)[number];

export function webProviderUrl(
  provider: "vidsrc" | "vidlink" | "vidy",
  media: Pick<Media, "id" | "type">,
  episode?: Pick<Episode, "season" | "number">,
  startAt = 0,
  restart = false,
) {
  // Share the established ID/episode/timestamp validation.
  const validated = new URL(vidsrcUrl(media, episode, startAt, restart));
  if (provider === "vidsrc") return validated.href;
  validated.hostname = provider === "vidy" ? "www.vidy.st" : "vidlink.pro";
  if (provider === "vidy" && validated.searchParams.has("startAt")) {
    validated.searchParams.set(
      "progress",
      validated.searchParams.get("startAt")!,
    );
    validated.searchParams.delete("startAt");
  }
  validated.pathname = validated.pathname.replace(/^\/embed/, "");
  return validated.href;
}
