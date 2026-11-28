import { useEffect } from "react";
import { postNativeMessage } from "../../platform/nativeBridge";
import { isDirectHost } from "../../platform/runtime";
import {
  prepareDashStream,
  prepareVidyHlsStream,
  prepareStreamPlaylist,
  prepareStreamVariants,
} from "../../lib/streamHandoff";
import { playbackKey, type Media, type Episode } from "../../types";
import type { createPlaybackController } from "./store";
import { toPlayableTarget } from "./session";
const targetKey = "cinesphere-stream-target";
const skipKey = "cinesphere-stream-skip";
export function rememberStreamTarget(
  media: Media,
  episode: Episode | undefined,
  restart: boolean | undefined,
  launchId: string,
  provider: "vidsrc" | "vidlink" | "vidy" = "vidsrc",
  resumeAt?: number,
): boolean {
  try {
    const key = playbackKey(media, episode);
    if (sessionStorage.getItem(skipKey) === `${provider}:${key}`) {
      sessionStorage.removeItem(skipKey);
      return false;
    }
    sessionStorage.setItem(
      targetKey,
      JSON.stringify({
        media,
        episode,
        restart: !!restart,
        launchId,
        provider,
        resumeAt,
        at: Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}
export function skipStreamOnce(
  key: string,
  provider: "vidsrc" | "vidlink" | "vidy" = "vidsrc",
) {
  sessionStorage.setItem(skipKey, `${provider}:${key}`);
}
export function useStreamReturn(
  controller: ReturnType<typeof createPlaybackController>,
  ready: boolean,
  returning: boolean,
  report: (value: string) => void,
) {
  useEffect(() => {
    if (!ready || !returning || !isDirectHost()) return;
    let completed = false;
    const receive = (event: Event) => {
      if (completed) return;
      let fallback: (() => void) | undefined;
      try {
        const payload = (event as CustomEvent).detail;
        const saved = JSON.parse(sessionStorage.getItem(targetKey) || "null");
        if (
          !saved ||
          payload?.launchId !== saved.launchId ||
          Date.now() - saved.at > 120000 ||
          !Number.isSafeInteger(saved.media?.id) ||
          saved.media.id <= 0 ||
          !["movie", "tv"].includes(saved.media.type)
        )
          throw new Error("Stream handoff expired. Open the title again.");
        if (
          saved.media.type === "tv" &&
          (!Number.isSafeInteger(saved.episode?.season) ||
            saved.episode.season < 1 ||
            !Number.isSafeInteger(saved.episode?.number) ||
            saved.episode.number < 1)
        )
          throw new Error("Invalid episode handoff.");
        const target = toPlayableTarget(saved.media, saved.episode);
        const provider = saved.provider ?? "vidsrc";
        const resumeAt: number | undefined =
          (provider === "vidy" || provider === "vidlink") &&
          Number.isFinite(saved.resumeAt) &&
          saved.resumeAt >= 0
            ? saved.resumeAt
            : undefined;
        if (
          (provider === "vidy" || provider === "vidlink") &&
          resumeAt !== undefined
        )
          fallback = () => {
            sessionStorage.removeItem(targetKey);
            controller.openStreamRecoveryFallback(target, provider, resumeAt);
          };
        const isDash = payload.transport === "dash";
        const isVidy =
          payload.transport === "hls-fmp4" ||
          (payload.transport === "hls" && payload.provider === "vidy");
        if (
          (isDash &&
            (provider !== "vidlink" || payload.provider !== "vidlink")) ||
          (isVidy && (provider !== "vidy" || payload.provider !== "vidy")) ||
          (!isDash &&
            !isVidy &&
            (provider !== "vidsrc" ||
              (payload.provider !== undefined &&
                payload.provider !== "vidsrc")))
        )
          throw new Error("Stream provider does not match this launch.");
        if (
          payload.transport !== undefined &&
          !["dash", "hls", "hls-fmp4"].includes(payload.transport)
        )
          throw new Error("Invalid stream transport.");
        const dash = isDash ? prepareDashStream(payload.dash) : undefined;
        const hls = isVidy ? prepareVidyHlsStream(payload.hls) : undefined;
        const playlist =
          isDash || isVidy
            ? ""
            : prepareStreamPlaylist(payload.playlist, payload.base);
        const variants =
          isDash || isVidy
            ? undefined
            : prepareStreamVariants(payload.variants);
        const subtitleLabels = Array.isArray(payload.subtitles)
          ? payload.subtitles
              .filter(
                (label: unknown): label is string =>
                  typeof label === "string" &&
                  label.trim().length > 0 &&
                  label.length <= 64,
              )
              .slice(0, 64)
          : [];
        completed = true;
        sessionStorage.removeItem(targetKey);
        controller.startCaptured(target, playlist, saved.restart, {
          launchId: saved.launchId,
          subtitleLabels,
          variants,
          dash,
          hls,
          provider,
          resumeAt,
        });
      } catch (error) {
        const launchId = (event as CustomEvent).detail?.launchId;
        postNativeMessage({ kind: "stream-player-ready", launchId });
        postNativeMessage({ kind: "stream-release", launchId });
        completed = true;
        fallback?.();
        report(
          error instanceof Error ? error.message : "Stream handoff failed.",
        );
      }
    };
    const claim = () => postNativeMessage({ kind: "stream-claim" });
    window.addEventListener("cinesphere-stream", receive);
    window.addEventListener("cinesphere-native-ready", claim);
    claim();
    return () => {
      window.removeEventListener("cinesphere-stream", receive);
      window.removeEventListener("cinesphere-native-ready", claim);
    };
  }, [controller, ready, returning, report]);
}
