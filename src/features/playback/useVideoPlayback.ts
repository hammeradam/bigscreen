import { useCallback, useEffect, useRef, useState } from "react";
import type { Episode, Media, Progress } from "../../types";
import { playbackKey } from "../../types";
import { useLatest } from "../../app/useLatest";
import { storage } from "../../lib/storage";
import { resumePosition } from "../../lib/media";
import { focusById } from "../../lib/remote";
export function useVideoPlayback({
  media,
  episode,
  restart,
  initialProgress,
  onProgress,
  progressProvider,
  report,
}: {
  media: Media;
  episode?: Episode;
  restart: boolean;
  initialProgress?: Progress;
  onProgress: (progress: Progress) => void;
  progressProvider?: "vidsrc" | "vidlink" | "vidy";
  report: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef<Progress | undefined>(undefined);
  const lastSave = useRef(0);
  const callbacks = useLatest({ onProgress, report });
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const updateBuffered = () => {
    const v = video.current;
    if (v)
      setBuffered(
        v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0,
      );
  };
  const [duration, setDuration] = useState(0);
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  const key = playbackKey(media, episode);
  const persist = useCallback(() => {
    if (!latest.current) return;
    const value = latest.current;
    void storage
      .setProgress(value)
      .then(() => callbacks.current.onProgress(value))
      .catch(() =>
        callbacks.current.report(
          "Viewing progress could not be saved on this device.",
        ),
      );
  }, [callbacks]);
  const seek = useCallback((delta: number) => {
    const v = video.current;
    if (v && Number.isFinite(v.duration))
      v.currentTime = Math.max(
        0,
        Math.min(v.duration - 0.1, v.currentTime + delta),
      );
  }, []);
  const toggle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (v.paused)
      void v
        .play()
        .catch(() =>
          setError(
            "Playback could not start. Check the media URL and its format.",
          ),
        );
    else v.pause();
  }, []);
  useEffect(() => {
    const v = video.current!;
    const hide = () => {
      if (document.hidden) {
        v.pause();
        persist();
      }
    };
    const mediaKeys = (e: KeyboardEvent) => {
      if ([10252, 415, 19, 412, 417].includes(e.keyCode)) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.keyCode === 412) seek(-10);
        else if (e.keyCode === 417) seek(10);
        else if (e.keyCode === 415)
          void v.play().catch(() => setError("Playback could not start."));
        else if (e.keyCode === 19) v.pause();
        else toggle();
      }
    };
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("keydown", mediaKeys);
    return () => {
      v.pause();
      persist();
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("keydown", mediaKeys);
    };
  }, [persist, seek, toggle]);
  const loaded = useCallback(() => {
    const v = video.current!;
    if (!Number.isFinite(v.duration)) {
      setError(
        "This first version requires a finite-duration video. Live streams are not supported yet.",
      );
      return;
    }
    setDuration(v.duration);
    v.currentTime = resumePosition(initialProgress, v.duration, restart);
    if (document.hidden) {
      setBuffering(false);
      return;
    }
    void v.play().catch(() => {
      setBuffering(false);
      focusById("player-toggle");
    });
  }, [initialProgress, restart]);
  const videoProps = {
    onLoadedMetadata: loaded,
    onProgress: updateBuffered,
    onCanPlay: () => setBuffering(false),
    onWaiting: () => setBuffering(true),
    onVolumeChange: () => {
      setMuted(video.current?.muted || false);
    },
    onPlaying: () => {
      setPlaying(true);
      setBuffering(false);
      setEnded(false);
    },
    onPause: () => {
      setPlaying(false);
      persist();
    },
    onEnded: () => {
      setEnded(true);
      persist();
    },
    onError: () => {
      setBuffering(false);
      setError(
        "The video could not be loaded. Its URL, codec, or access policy may be unsupported.",
      );
    },
    onTimeUpdate: () => {
      updateBuffered();
      const v = video.current!;
      setTime(v.currentTime);
      if (!Number.isFinite(v.duration) || !v.duration) return;
      latest.current = {
        key,
        media,
        episode,
        seconds: v.currentTime,
        duration: v.duration,
        updatedAt: Date.now(),
        ...(progressProvider
          ? { provider: progressProvider, positionKnown: true }
          : {}),
      };
      if (Date.now() - lastSave.current > 5000) {
        lastSave.current = Date.now();
        persist();
      }
    },
  };
  return {
    video,
    videoProps,
    playing,
    muted,
    time,
    duration,
    buffered,
    buffering,
    error,
    ended,
    setError,
    setBuffering,
    setMuted,
    setEnded,
    seek,
    toggle,
  };
}
