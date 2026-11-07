import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
import { vidsrcUrl } from "../../lib/providers";
import { WebPlayer } from "./WebPlayer";

export function EmbeddedPlayer(props: {
  onStart?: (
    media: Media,
    episode: Episode | undefined,
    provider: "vidsrc" | "cinezo",
  ) => Promise<void>;
  startAt?: number;
  restart?: boolean;
  media: Media;
  client: CatalogClient;
  episode?: Episode;
  back: () => void;
  native: () => void;
}) {
  return (
    <WebPlayer
      {...props}
      provider="vidsrc"
      url={vidsrcUrl(props.media, props.episode, props.startAt, props.restart)}
    />
  );
}
