import type { Episode, Media } from "../types";

// The next episode comes from the season summary already on the media record,
// so the card can be published without another catalog request.
export function nextEpisodeOf(
  media: Pick<Media, "type" | "seasons">,
  episode?: Pick<Episode, "season" | "number">,
): { season: number; episode: number } | null {
  if (media.type !== "tv" || !episode) return null;
  const seasons = media.seasons ?? [];
  const index = seasons.findIndex((season) => season.number === episode.season);
  if (index < 0) return null;
  if (episode.number < seasons[index].episodes)
    return { season: episode.season, episode: episode.number + 1 };
  const following = seasons
    .slice(index + 1)
    .find((season) => season.episodes > 0);
  return following ? { season: following.number, episode: 1 } : null;
}
