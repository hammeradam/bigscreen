import { useEffect, useRef, type RefObject } from "react";
import { useLatest } from "../../app/useLatest";
import {
  mediaKey,
  playbackKey,
  type Media,
  type Episode,
  type Source,
  type Preferences,
} from "../../types";
import { storage } from "../../lib/storage";
import type { SubtitleDownload } from "../../lib/openSubtitles";
import { useTitleSubtitles } from "./useTitleSubtitles";
import { restoreSavedSubtitle } from "./restoreSavedSubtitle";
import { stageSubtitle, stageSubtitleText } from "./stageSubtitle";
export function useSubtitleSession({
  media,
  episode,
  source,
  preferences,
  report,
  video,
  setSubtitleMenuOpen,
}: {
  media: Media;
  episode?: Episode;
  source: Source;
  preferences: Preferences;
  report: (message: string) => void;
  video: RefObject<HTMLVideoElement>;
  setSubtitleMenuOpen: (open: boolean) => void;
}) {
  const subtitleRequest = useRef<AbortController | null>(null);
  useEffect(() => () => subtitleRequest.current?.abort(), []);
  const capturedSubtitle = useTitleSubtitles(
    media,
    episode,
    source,
    preferences.subtitles,
    report,
  );
  const savedKey = playbackKey(media, episode);
  const latestMedia = useLatest(media);
  const latestEpisode = useLatest(episode);
  const latestReport = useLatest(report);
  const latestLoad = useLatest(capturedSubtitle.load);
  const savedRestore = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    savedRestore.current = controller;
    void (async () => {
      try {
        const [saved, preference] = await Promise.all([
          storage.savedSubtitle(savedKey),
          storage.subtitlePreference(mediaKey(latestMedia.current)),
        ]);
        if (controller.signal.aborted || !saved) return;
        if (!(preference?.enabled ?? preferences.subtitles)) return;
        const restored = await restoreSavedSubtitle(
          saved,
          latestMedia.current,
          latestEpisode.current,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (restored.status === "missing") {
          await storage.clearSavedSubtitle(savedKey).catch(() => {});
          if (!controller.signal.aborted)
            latestReport.current(
              "Your saved OpenSubtitles subtitle is no longer available. Choose another in Subtitles.",
            );
          return;
        }
        const element = video.current;
        if (!element) return;
        await stageSubtitleText(element, restored.text, controller.signal);
        if (
          controller.signal.aborted ||
          !element.isConnected ||
          video.current !== element
        )
          return;
        latestLoad.current(restored.label, restored.text);
      } catch {
        if (!controller.signal.aborted)
          latestReport.current(
            "Your saved OpenSubtitles subtitle could not be restored.",
          );
      }
    })();
    return () => {
      controller.abort();
      if (savedRestore.current === controller) savedRestore.current = null;
    };
  }, [
    savedKey,
    preferences.subtitles,
    video,
    latestMedia,
    latestEpisode,
    latestReport,
    latestLoad,
  ]);
  const subtitles = capturedSubtitle.enabled;
  useEffect(() => {
    const tracks = video.current?.textTracks;
    if (tracks)
      for (let i = 0; i < tracks.length; i++)
        tracks[i].mode = subtitles ? "showing" : "hidden";
  }, [subtitles, video]);
  const chooseSubtitle = async (label: string | null) => {
    savedRestore.current?.abort();
    subtitleRequest.current?.abort();
    const controller = new AbortController();
    subtitleRequest.current = controller;
    const element = video.current;
    try {
      if (label === "Attached subtitles" && source.subtitleUrl && element) {
        await stageSubtitle(element, source.subtitleUrl, controller.signal);
        if (
          controller.signal.aborted ||
          !element.isConnected ||
          video.current !== element
        )
          return;
      }
      capturedSubtitle.choose(label);
      setSubtitleMenuOpen(false);
    } catch (error) {
      if (!controller.signal.aborted) report((error as Error).message);
    }
  };

  const loadSubtitle = async (
    download: SubtitleDownload,
    signal: AbortSignal,
  ) => {
    savedRestore.current?.abort();
    const element = video.current;
    if (!element) return;
    await stageSubtitleText(element, download.text, signal);
    if (signal.aborted || !element.isConnected || video.current !== element)
      return;
    capturedSubtitle.load(download.label, download.text, {
      fileId: download.fileId,
      language: download.language,
    });
    setSubtitleMenuOpen(false);
  };
  return {
    capturedSubtitle,
    subtitles,
    chooseSubtitle,
    loadSubtitle,
    open: () => {
      savedRestore.current?.abort();
      setSubtitleMenuOpen(true);
    },
    close: () => {
      subtitleRequest.current?.abort();
      setSubtitleMenuOpen(false);
    },
  };
}
