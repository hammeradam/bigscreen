import { useCallback, useEffect, useRef, useState } from "react";
import type { Episode, Media, Progress } from "../../types";
import { playbackKey } from "../../types";
import { useLatest } from "../../app/useLatest";
import { storage } from "../../lib/storage";
import { resumePosition } from "../../lib/media";
import { confirmResumeSeek } from "./resumeSeek";
import { focusById } from "../../lib/remote";
export function useVideoPlayback({
  media,
  episode,
  restart,
  initialProgress,
  resumeAt,
  onProgress,
  progressProvider,
  report,
}: {
  media: Media;
  episode?: Episode;
  restart: boolean;
  initialProgress?: Progress;
  resumeAt?: number;
  onProgress: (progress: Progress) => void;
  progressProvider?: "vidsrc" | "vidlink" | "vidy";
  report: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef<Progress | undefined>(undefined);
  const initialized = useRef(false);
  // The query prop changes as progress is published. An attempt must retain
  // its intended position until the engine has actually reached it.
  const resumeEntry = useRef(initialProgress);
  const resumeRestart = useRef(restart);
  const retryTarget = useRef(resumeAt);
  const cancelResume = useRef<() => void>();
  const lastSave = useRef(0);
  const callbacks = useLatest({ onProgress, report });
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [pendingSeek, setPendingSeek] = useState<{ target: number }>();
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
    if (!initialized.current || !latest.current) return;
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
  const resetResume = useCallback(() => {
    setPendingSeek(undefined);
    cancelResume.current?.();
    cancelResume.current = undefined;
    initialized.current = false;
    if (latest.current) {
      retryTarget.current = latest.current.seconds;
    }
    latest.current = undefined;
    lastSave.current = 0;
  }, []);
  const getRecoveryPosition = useCallback(
    () =>
      latest.current?.seconds ??
      retryTarget.current ??
      resumePosition(
        resumeEntry.current,
        resumeEntry.current?.duration ?? 0,
        resumeRestart.current,
      ),
    [],
  );
  const seekTo = useCallback((position: number) => {
    const v = video.current;
    if (!v || !Number.isFinite(v.duration)) return;
    const target = Math.max(0, Math.min(v.duration - 0.1, position));
    setPendingSeek({ target });
    v.currentTime = target;
  }, []);
  const getSeekTime = () =>
    pendingSeek?.target ?? video.current?.currentTime ?? time;
  const seek = (delta: number) => seekTo(getSeekTime() + delta);
  useEffect(() => {
    if (!pendingSeek) return;
    // Give the engine time to start the seek. An active seek can take longer
    // while buffering and will finish through a media event.
    const timeout = window.setTimeout(() => {
      const v = video.current;
      if (!v || v.seeking) return;
      setTime(v.currentTime);
      setPendingSeek((current) =>
        current === pendingSeek ? undefined : current,
      );
    }, 1500);
    return () => window.clearTimeout(timeout);
  }, [pendingSeek]);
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
      if ([10252, 415, 19].includes(e.keyCode)) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.keyCode === 415)
          void v.play().catch(() => setError("Playback could not start."));
        else if (e.keyCode === 19) v.pause();
        else toggle();
      }
    };
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("keydown", mediaKeys);
    return () => {
      cancelResume.current?.();
      v.pause();
      persist();
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("keydown", mediaKeys);
    };
  }, [persist, toggle]);
  const loaded = useCallback(() => {
    const v = video.current!;
    if (!Number.isFinite(v.duration)) {
      setError(
        "This first version requires a finite-duration video. Live streams are not supported yet.",
      );
      return;
    }
    setDuration(v.duration);
    // Repeated metadata must not rewind a confirmed attempt (notably Start over).
    if (initialized.current || cancelResume.current) return;
    const target =
      retryTarget.current === undefined
        ? resumePosition(resumeEntry.current, v.duration, resumeRestart.current)
        : // Retry must not apply first-launch watched/restart policy near the end.
          Math.max(0, Math.min(retryTarget.current, v.duration - 0.1));
    cancelResume.current = confirmResumeSeek(
      v,
      target,
      () => {
        initialized.current = true;
        // Recovery can happen before the first normal playback sample.
        retryTarget.current = v.currentTime;
        setTime(v.currentTime);
      },
      () => {
        v.pause();
        setBuffering(false);
        setError("The saved position could not be restored. Try again.");
      },
    );
    if (document.hidden) {
      setBuffering(false);
      return;
    }
    void v.play().catch(() => {
      setBuffering(false);
      focusById("player-toggle");
    });
  }, []);
  const recordProgress = (v: HTMLVideoElement) => {
    // HLS can report time before resume finishes, and currentTime can expose
    // an unbuffered seek target. Neither is a position to save or retry from.
    if (
      !initialized.current ||
      v.seeking ||
      !Number.isFinite(v.duration) ||
      v.duration <= 0
    )
      return;
    const now = Date.now();
    latest.current = {
      key,
      media,
      episode,
      seconds: v.currentTime,
      duration: v.duration,
      updatedAt: now,
      ...(progressProvider
        ? { provider: progressProvider, positionKnown: true }
        : {}),
    };
    if (now - lastSave.current > 5000) {
      lastSave.current = now;
      persist();
    }
  };
  const videoProps = {
    onLoadedMetadata: loaded,
    onEmptied: resetResume,
    onProgress: updateBuffered,
    onCanPlay: () => setBuffering(false),
    onWaiting: () => setBuffering(true),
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
      setPendingSeek(undefined);
      setBuffering(false);
      setError(
        "The video could not be loaded. Its URL, codec, or access policy may be unsupported.",
      );
    },
    onSeeked: () => {
      const v = video.current!;
      if (v.seeking) return;
      recordProgress(v);
      setTime(v.currentTime);
      setPendingSeek(undefined);
    },
    onTimeUpdate: () => {
      updateBuffered();
      const v = video.current!;
      const position = v.currentTime;
      setTime(position);
      if (!v.seeking)
        setPendingSeek((current) =>
          current && Math.abs(position - current.target) <= 0.5
            ? undefined
            : current,
        );
      recordProgress(v);
    },
  };
  return {
    video,
    videoProps,
    playing,
    time,
    timelineTime: pendingSeek?.target ?? time,
    duration,
    buffered,
    buffering,
    error,
    ended,
    setError,
    setBuffering,
    setEnded,
    seek,
    seekTo,
    getSeekTime,
    toggle,
    resetResume,
    getRecoveryPosition,
  };
}
