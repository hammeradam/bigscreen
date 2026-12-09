import type { CaptureProvider } from "../../lib/providers";
import type { Episode, Media } from "../../types";
import type { StreamRecovery } from "./session";
import type { CatalogClient } from "../../lib/tmdb";
export type WebPlayerProps = {
  onStart?: (
    media: Media,
    episode: Episode | undefined,
    provider: "vidsrc" | "cinezo" | "vidlink" | "vidy",
    restart?: boolean,
  ) => Promise<void>;
  onCaptureFailure?: (
    provider: CaptureProvider,
    position: number,
    message: string,
  ) => void;
  startAt?: number;
  restart?: boolean;
  recovery?: StreamRecovery;
  media: Media;
  client: CatalogClient;
  provider: "vidsrc" | "cinezo" | "vidlink" | "vidy";
  url: string;
  episode?: Episode;
  back: () => void;
  native: () => void;
};
