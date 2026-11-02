import type { Episode, Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
export type WebPlayerProps = {
  media: Media;
  client: CatalogClient;
  provider: "cinezo" | "vidsrc";
  url: string;
  episode?: Episode;
  back: () => void;
  native: () => void;
};
