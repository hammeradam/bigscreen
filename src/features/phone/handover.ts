import { isContinuing, isWatched } from "../../lib/progress";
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
    artwork: media.backdrop
      ? image(media.backdrop, "original")
      : (image(media.poster, "w780") ?? null),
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
export function progressMessage(
  progress: Progress[],
  history: { key: string; watched: boolean; updatedAt: number }[] = [],
): string {
  const effective = new Map(
    progress.map((entry) => [
      entry.key,
      { key: entry.key, watched: isWatched(entry), updatedAt: entry.updatedAt },
    ]),
  );
  for (const entry of history)
    effective.set(entry.key, {
      key: entry.key,
      watched: entry.watched,
      updatedAt: entry.updatedAt,
    });
  const entries = [...effective.values()]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 500);
  return JSON.stringify({ kind: "progress", entries });
}

// Only display metadata and playback coordinates leave the TV library.
export function libraryMessage(
  saved: Media[],
  progress: Progress[],
  follows: {
    seriesId: number;
    following: boolean;
    remindersEnabled: boolean;
  }[] = [],
): string {
  const summary = (media: Media) => ({
    type: media.type,
    id: media.id,
    title: media.title.slice(0, 160),
    year: Number(media.year) || undefined,
    poster: image(media.poster, "w342") ?? undefined,
  });
  return JSON.stringify({
    kind: "library",
    follows: follows.slice(0, 500).map((f) => ({
      seriesId: f.seriesId,
      following: f.following,
      remindersEnabled: f.remindersEnabled,
    })),
    saved: saved.slice(0, 500).map(summary),
    continuing: [...progress]
      .filter(isContinuing)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 500)
      .map((entry) => ({
        ...summary(entry.media),
        key: entry.key,
        season: entry.episode?.season,
        episode: entry.episode?.number,
        seconds: entry.seconds,
        duration: entry.duration,
        provider: entry.provider,
        positionKnown: entry.positionKnown,
        updatedAt: entry.updatedAt,
      })),
  });
}
