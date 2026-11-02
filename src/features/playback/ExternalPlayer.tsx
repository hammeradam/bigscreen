import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
import { constructCinezoUrl } from "../../lib/cinezo";
import { WebPlayer } from "./WebPlayer";

export function ExternalPlayer(props: {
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
      url={constructCinezoUrl(props.media, props.episode)}
    />
  );
}
