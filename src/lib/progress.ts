import { mediaKey, type Media, type Progress } from "../types";
export function isWatched(entry: Progress) {
  return (
    entry.watched ??
    (entry.duration > 0 &&
      entry.seconds > 0 &&
      entry.duration - entry.seconds <= Math.min(15, entry.duration * 0.05))
  );
}
export function latestProgress(media: Media, entries: Progress[]) {
  return entries
    .filter((entry) => mediaKey(entry.media) === mediaKey(media))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

export function isContinuing(entry: Progress) {
  return (entry.seconds > 0 || Boolean(entry.provider)) && !isWatched(entry);
}
