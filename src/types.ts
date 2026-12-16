export type MediaType = "movie" | "tv";
export interface CastMember {
  name: string;
  character?: string;
  profile?: string | null;
}
export interface MovieCollection {
  id: number;
  name: string;
  items: Media[];
}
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
  castMembers?: CastMember[];
  logo?: string | null;
  seasons?: { number: number; name: string; episodes: number }[];
  recommendations?: Media[];
  collection?: { id: number; name: string };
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
  playbackProvider: "native" | "vidsrc" | "cinezo" | "vidlink" | "vidy";
  token: string;
  language: string;
  autoplay: boolean;
  subtitles: boolean;
  largeText: boolean;
  reducedMotion: boolean;
  developerButton?: boolean;
  backgroundTint?: boolean;
  pageTransitions?: boolean;
  focusTargets?: boolean;
  layoutBounds?: boolean;
}
export interface Progress {
  provider?: "vidsrc" | "cinezo" | "vidlink" | "vidy";
  positionKnown?: boolean;
  watched?: boolean;
  key: string;
  media: Media;
  episode?: Episode;
  seconds: number;
  duration: number;
  updatedAt: number;
}
export interface StreamVariant {
  playlist: string;
  base: string;
  width: number;
  height: number;
  bandwidth: number;
  codecs: string;
  videoRange?: "SDR" | "PQ" | "HLG";
}
export interface Source {
  /** Session-only native relay registration. */
  dash?: { url: string; codecs: string[] };
  /** Session-only opaque Vidy fMP4 HLS registration. */
  hls?: { url: string };
  captureProvider?: "vidsrc" | "vidlink" | "vidy";
  /** Session-only captured HLS; never persisted as a source. */
  playlist?: string;
  /** Session-only quality ladder from one provider server. */
  streamVariants?: StreamVariant[];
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
  developerButton: false,
  backgroundTint: true,
  pageTransitions: true,
  focusTargets: false,
  layoutBounds: false,
};
