import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
import { webProviderUrl } from "../../lib/providers";
import { WebPlayer } from "./WebPlayer";
import type { WebPlayerProps } from "./webPlayerProps";

export function EmbeddedPlayer(props: {
  onStart?: (
    media: Media,
    episode: Episode | undefined,
    provider: "vidsrc" | "cinezo" | "vidlink" | "vidy",
  ) => Promise<void>;
  provider?: "vidsrc" | "vidlink" | "vidy";
  onCaptureFailure?: WebPlayerProps["onCaptureFailure"];
  startAt?: number;
  restart?: boolean;
  recovery?: WebPlayerProps["recovery"];
  media: Media;
  client: CatalogClient;
  episode?: Episode;
  back: () => void;
  native: () => void;
}) {
  return (
    <WebPlayer
      {...props}
      provider={props.provider ?? "vidsrc"}
      url={webProviderUrl(
        props.provider ?? "vidsrc",
        props.media,
        props.episode,
        props.recovery?.position ?? props.startAt,
        props.restart || props.recovery?.position === 0,
      )}
    />
  );
}
