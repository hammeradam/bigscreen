import type { Episode, Media } from "../../types";
import { vidsrcUrl } from "../../lib/providers";
import { WebPlayer } from "./WebPlayer";

export function EmbeddedPlayer(props: {
  media: Media;
  episode?: Episode;
  back: () => void;
  native: () => void;
}) {
  return (
    <WebPlayer
      {...props}
      provider="vidsrc"
      url={vidsrcUrl(props.media, props.episode)}
    />
  );
}
