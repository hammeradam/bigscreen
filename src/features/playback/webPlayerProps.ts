import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
export type WebPlayerProps = {
  onStart?: (
    media: Media,
    episode: Episode | undefined,
    provider: "vidsrc" | "cinezo" | "vidlink" | "vidy",
    restart?: boolean,
  ) => Promise<void>;
  restart?: boolean;
  media: Media;
  client: CatalogClient;
  provider: "vidsrc" | "cinezo" | "vidlink" | "vidy";
  url: string;
  episode?: Episode;
  back: () => void;
  native: () => void;
};
