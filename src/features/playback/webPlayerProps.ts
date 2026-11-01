import type { Episode, Media } from "../../types";
export type WebPlayerProps = {
  media: Media;
  provider: "cinezo" | "vidsrc";
  url: string;
  episode?: Episode;
  back: () => void;
  native: () => void;
};
