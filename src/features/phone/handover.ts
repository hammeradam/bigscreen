import { isWatched } from "../../lib/progress";
import { image } from "../../lib/tmdb";
import type { Episode, Media, Progress } from "../../types";

export function catalogTokenMessage(token: string, language: string): string {
  return JSON.stringify({
    kind: "catalog-token",
    token: token.slice(0, 4096),
    language: language.slice(0, 16),
  });
}

// The host pairs this card with the launch id of the provider open that
// follows it, so the phone only sees the title the TV is about to play.
export function providerContextMessage(
  launchId: string,
  media: Media,
  episode: Episode | undefined,
  next: { season: number; episode: number } | null,
): string {
  const tv = media.type === "tv";
  return JSON.stringify({
    kind: "provider-context",
    launchId,
    nowPlaying: {
      title: media.title.slice(0, 160),
      poster: image(media.poster, "w342") ?? null,
      type: media.type,
      season: tv ? (episode?.season ?? null) : null,
      episode: tv ? (episode?.number ?? null) : null,
      episodeTitle: tv ? (episode?.title.slice(0, 160) ?? null) : null,
      hasNext: Boolean(next),
    },
    titleType: media.type,
    titleId: media.id,
    next: next ?? null,
  });
}

// Keys and effective flags only. Media metadata never leaves the app, and the
// host replaces its snapshot with each message.
export function progressMessage(progress: Progress[]): string {
  const entries = [...progress]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 500)
    .map((entry) => ({
      key: entry.key,
      watched: isWatched(entry),
      updatedAt: entry.updatedAt,
    }));
  return JSON.stringify({ kind: "progress", entries });
}
