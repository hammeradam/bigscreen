import type { CaptureProvider } from "../../lib/providers";
import type { Episode, Media, Source } from "../../types";
export type PlayableTarget =
  | { media: Media & { type: "movie" }; episode?: never }
  | { media: Media & { type: "tv" }; episode: Episode };
export function toPlayableTarget(
  media: Media,
  episode?: Episode,
): PlayableTarget {
  if (media.type === "tv") {
    if (!episode)
      throw new Error("Choose an episode before playing this series.");
    return { media: { ...media, type: "tv" }, episode };
  }
  return { media: { ...media, type: "movie" } };
}
export type StreamRecovery = {
  position: number;
  failedSources?: CaptureProvider[];
};
export type PlaybackState =
  | { kind: "idle" }
  | { kind: "preparing"; target: PlayableTarget }
  | {
      kind: "source-picker";
      target: PlayableTarget;
      provider: CaptureProvider;
      position: number;
      error: string;
      failedSources: CaptureProvider[];
    }
  | { kind: "setup"; target: PlayableTarget }
  | { kind: "source-edit"; target: PlayableTarget; existing?: Source }
  | {
      kind: "native";
      target: PlayableTarget;
      provider: "native";
      source: Source;
      restart: boolean;
      resumeAt?: number;
      failedSources?: CaptureProvider[];
    }
  | {
      kind: "web-resume";
      target: PlayableTarget;
      provider: "vidsrc" | "cinezo" | "vidlink" | "vidy";
      position: number;
    }
  | { kind: "resume"; target: PlayableTarget; source: Source; position: number }
  | {
      kind: "web";
      target: PlayableTarget;
      provider: "vidsrc" | "cinezo" | "vidlink" | "vidy";
      restart?: boolean;
      recovery?: StreamRecovery;
    };
