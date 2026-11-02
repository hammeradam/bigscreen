import type { EpisodeSummary, ProgressMark } from "./catalog";

export type LatestMark = {
  season: number;
  number: number;
  watched: boolean;
  updatedAt: number;
};
const keyPattern = /^tv:([1-9]\d*):([1-9]\d*):([1-9]\d*)$/;

export function latestMark(
  titleId: number,
  progress: Record<string, ProgressMark>,
): LatestMark | null {
  let latest: LatestMark | null = null;
  for (const [key, mark] of Object.entries(progress)) {
    const match = keyPattern.exec(key);
    if (!match || Number(match[1]) !== titleId) continue;
    const season = Number(match[2]);
    const number = Number(match[3]);
    if (!latest || mark.updatedAt > latest.updatedAt)
      latest = {
        season,
        number,
        watched: mark.watched,
        updatedAt: mark.updatedAt,
      };
  }
  return latest;
}

function aired(episode: EpisodeSummary) {
  return (
    !episode.airDate || episode.airDate <= new Date().toISOString().slice(0, 10)
  );
}

// The TV's rule: resume an in-progress episode; otherwise take the first
// unwatched, already-aired episode after the latest entry in this season.
export function defaultEpisode(
  titleId: number,
  season: number,
  episodes: EpisodeSummary[],
  progress: Record<string, ProgressMark>,
): EpisodeSummary | null {
  const latest = latestMark(titleId, progress);
  if (latest && latest.season === season && !latest.watched) {
    return episodes.find((episode) => episode.number === latest.number) ?? null;
  }
  const after = latest && latest.season === season ? latest.number : 0;
  return (
    episodes.find(
      (episode) =>
        episode.number > after &&
        aired(episode) &&
        !progress[`tv:${titleId}:${season}:${episode.number}`]?.watched,
    ) ?? null
  );
}
