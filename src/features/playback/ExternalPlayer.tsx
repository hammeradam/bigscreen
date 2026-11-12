import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
import { constructCinezoUrl } from "../../lib/cinezo";
import { WebPlayer } from "./WebPlayer";

export function ExternalPlayer(props: {
  onStart?: (
    media: Media,
    episode: Episode | undefined,
    provider: "vidsrc" | "cinezo" | "vidlink" | "vidy",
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
      provider="cinezo"
      url={
        constructCinezoUrl(props.media, props.episode) +
        ((props.startAt ?? 0) > 0 || props.restart
          ? `?startAt=${props.restart ? 0 : Math.floor(props.startAt ?? 0)}`
          : "")
      }
    />
  );
}
