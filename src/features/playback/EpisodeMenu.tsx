import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Loading, Modal } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
import type { CatalogClient } from "../../lib/tmdb";
import type { Episode, Media } from "../../types";
import { seasonQuery } from "../catalog/queries";

export function EpisodeMenu({
  media,
  episode,
  client,
  onChoose,
  onClose,
}: {
  media: Media;
  episode: Episode;
  client: CatalogClient;
  onChoose: (episode: Episode) => void;
  onClose: () => void;
}) {
  const season = useQuery(seasonQuery(client, media, episode.season));
  const now = Date.now();
  const episodes = [
    ...(season.data ?? []).filter(
      (item) =>
        item.number !== episode.number &&
        !(item.airDate && Date.parse(item.airDate) > now),
    ),
    episode,
  ].sort((a, b) => a.number - b.number);
  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", back, true);
    return () => window.removeEventListener("keydown", back, true);
  }, [onClose]);
  return (
    <Modal
      label="Episodes"
      initial={`player-episode-${episode.number}`}
      onClose={onClose}
    >
      <h2>Season {episode.season} episodes</h2>
      <div className="subtitle-options player-episode-list">
        {episodes.map((item) => {
          const current = item.number === episode.number;
          return (
            <Button
              key={item.number}
              id={`player-episode-${item.number}`}
              aria-current={current ? "true" : undefined}
              onClick={() => (current ? onClose() : onChoose(item))}
            >
              {item.number}. {item.title}
              {current && " · Now playing"}
            </Button>
          );
        })}
      </div>
      {season.isPending && <Loading label="Loading episodes…" />}
      {season.isError && (
        <div>
          <p>Episodes couldn’t load.</p>
          <Button
            id="player-episodes-retry"
            onClick={() => void season.refetch()}
          >
            Try again
          </Button>
        </div>
      )}
      <Button id="player-episodes-close" onClick={onClose}>
        Close
      </Button>
    </Modal>
  );
}
