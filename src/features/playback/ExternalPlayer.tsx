import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
import { constructCinezoUrl } from "../../lib/cinezo";
import type { StreamRecovery } from "./session";
import { WebPlayer } from "./WebPlayer";

export function ExternalPlayer(props: {
  onStart?: (
    media: Media,
    episode: Episode | undefined,
    provider: "vidsrc" | "cinezo" | "vidlink" | "vidy",
  ) => Promise<void>;
  startAt?: number;
  recovery?: StreamRecovery;
  restart?: boolean;
  media: Media;
  client: CatalogClient;
  episode?: Episode;
  back: () => void;
  native: () => void;
}) {
  const startAt = props.recovery?.position ?? props.startAt ?? 0;
  return (
    <WebPlayer
      {...props}
      provider="cinezo"
      url={
        constructCinezoUrl(props.media, props.episode) +
        (startAt > 0 || props.restart || props.recovery
          ? `?startAt=${props.restart ? 0 : Math.floor(startAt)}`
          : "")
      }
    />
  );
}
