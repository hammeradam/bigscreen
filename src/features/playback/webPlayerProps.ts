import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
export type WebPlayerProps = {
  onStart?: (
    media: Media,
    episode: Episode | undefined,
    provider: "vidsrc" | "cinezo",
    restart?: boolean,
  ) => Promise<void>;
  restart?: boolean;
  media: Media;
  client: CatalogClient;
  provider: "cinezo" | "vidsrc";
  url: string;
  episode?: Episode;
  back: () => void;
  native: () => void;
};
