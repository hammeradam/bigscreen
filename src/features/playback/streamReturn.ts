import { useEffect } from "react";
import { postNativeMessage } from "../../platform/nativeBridge";
import { isDirectHost } from "../../platform/runtime";
import { prepareStreamPlaylist } from "../../lib/streamHandoff";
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
): boolean {
  try {
    const key = playbackKey(media, episode);
    if (sessionStorage.getItem(skipKey) === key) {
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
        at: Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}
export function skipStreamOnce(key: string) {
  sessionStorage.setItem(skipKey, key);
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
        const playlist = prepareStreamPlaylist(payload.playlist, payload.base);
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
        controller.startCaptured(
          toPlayableTarget(saved.media, saved.episode),
          playlist,
          saved.restart,
          { launchId: saved.launchId, subtitleLabels },
        );
      } catch (error) {
        completed = true;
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
