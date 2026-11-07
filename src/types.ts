export type MediaType = "movie" | "tv";
export interface Media {
  id: number;
  type: MediaType;
  title: string;
  overview: string;
  year: string;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  rating?: number;
  votes?: number;
  runtime?: number;
  certification?: string;
  director?: string;
  cast?: string[];
  logo?: string | null;
  seasons?: { number: number; name: string; episodes: number }[];
  recommendations?: Media[];
}
export interface Episode {
  id: number;
  number: number;
  season: number;
  title: string;
  overview: string;
  still: string | null;
  runtime?: number;
  airDate?: string;
}
export interface Preferences {
  playbackSetupComplete?: boolean;
  playbackProvider: "vidsrc" | "native" | "cinezo";
  token: string;
  language: string;
  autoplay: boolean;
  subtitles: boolean;
  largeText: boolean;
  reducedMotion: boolean;
}
export interface Progress {
  provider?: "vidsrc" | "cinezo";
  positionKnown?: boolean;
  watched?: boolean;
  key: string;
  media: Media;
  episode?: Episode;
  seconds: number;
  duration: number;
  updatedAt: number;
}
export interface Source {
  /** Session-only captured HLS; never persisted as a source. */
  playlist?: string;
  /** Session-only launch id for captured subtitle claims. */
  streamId?: string;
  /** Session-only labels captured with the playlist. */
  subtitleLabels?: string[];
  key: string;
  url: string;
  subtitleUrl?: string;
}
export const mediaKey = (media: Pick<Media, "id" | "type">) =>
  `${media.type}:${media.id}`;
export const playbackKey = (media: Media, episode?: Episode) =>
  `${mediaKey(media)}${episode ? `:${episode.season}:${episode.number}` : ""}`;
export const defaults: Preferences = {
  playbackProvider: "cinezo",
  token: "",
  language: "en-US",
  autoplay: true,
  subtitles: false,
  largeText: false,
  reducedMotion: false,
};
