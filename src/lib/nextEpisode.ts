import type { Episode, Media } from "../types";

export type NextTarget = { season: number; episode: number };

type SeasonEpisode = Pick<Episode, "season" | "number" | "airDate">;

// Seasons come from the media summary; episode lists come from the catalog
// cache the details screen already filled, so no extra request is needed.
export function nextSeasonNumber(
  media: Pick<Media, "seasons">,
  season: number,
): number | null {
  const following = (media.seasons ?? [])
    .filter((item) => item.number > season && item.episodes > 0)
    .sort((a, b) => a.number - b.number);
  return following[0]?.number ?? null;
}

function aired(candidate: SeasonEpisode, now: number): NextTarget | null {
  // An absent or unparseable air date cannot prove the episode is unaired.
  const airTime = candidate.airDate ? Date.parse(candidate.airDate) : NaN;
  if (Number.isFinite(airTime) && airTime > now) return null;
  return { season: candidate.season, episode: candidate.number };
}

export function airedNextEpisode(input: {
  media: Pick<Media, "type" | "seasons">;
  episode?: Pick<Episode, "season" | "number">;
  currentSeason?: readonly SeasonEpisode[];
  nextSeason?: readonly SeasonEpisode[];
  now?: number;
}): NextTarget | null {
  const { media, episode, currentSeason } = input;
  if (media.type !== "tv" || !episode || !currentSeason) return null;
  const now = input.now ?? Date.now();
  const sameSeason = currentSeason
    .filter((item) => item.number > episode.number)
    .sort((a, b) => a.number - b.number)[0];
  if (sameSeason) return aired(sameSeason, now);
  const following = nextSeasonNumber(media, episode.season);
  if (following === null || !input.nextSeason) return null;
  const first = [...input.nextSeason].sort((a, b) => a.number - b.number)[0];
  return first ? aired(first, now) : null;
}
