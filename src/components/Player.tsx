import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Captions,
  Volume2,
  VolumeX,
  Settings2,
} from "lucide-react";
import type { Episode, Media, Preferences, Progress, Source } from "../types";
import { playbackKey } from "../types";
import { storage } from "../lib/storage";
import { clock, resumePosition, validateMediaUrl } from "../lib/media";
import { focusById } from "../lib/remote";
import { Button, Modal, PlayIcon } from "./UI";
export function SourceDialog({
  media,
  episode,
  existing,
  onClose,
  start,
  report,
}: {
  media: Media;
  episode?: Episode;
  existing?: Source;
  onClose: () => void;
  start: (source: Source, restart: boolean) => void;
  report: (message: string) => void;
}) {
  const [url, setUrl] = useState(existing?.url || "");
  const [subtitle, setSubtitle] = useState(existing?.subtitleUrl || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const close = () => {
    active.current = false;
    onClose();
  };
  const submit = async (restart: boolean) => {
    if (busy) return;
    try {
      setBusy(true);
      setError("");
      const source = {
        key: playbackKey(media, episode),
        url: validateMediaUrl(url),
        subtitleUrl: subtitle.trim() ? validateMediaUrl(subtitle) : undefined,
      };
      await storage.setSource(source);
      if (active.current) start(source, restart);
    } catch (e) {
      if (!active.current) return;
      const message =
        e instanceof Error
          ? e.message
          : "The playback source could not be saved.";
      setError(message);
      report(message);
    } finally {
      if (active.current) setBusy(false);
    }
  };
  return (
    <Modal label="Playback source" initial="source-url" onClose={close}>
      <div className="eyebrow">YOUR PLAYBACK SOURCE</div>
      <h2>{media.title}</h2>
      {episode && (
        <p>
          S{episode.season} E{episode.number} · {episode.title}
        </p>
      )}
      <p>
        TMDB provides artwork and information, not video streams. Add a
        compatible HTTPS video URL you have access to. MP4 is the initial
        target; codec support varies by TV.
      </p>
      <label htmlFor="source-url">Video URL</label>
      <input
        id="source-url"
        data-focus="source-url"
        type="url"
        autoComplete="off"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://your-media-host/movie.mp4"
      />
      <label htmlFor="source-subtitle">
        Subtitle URL <span className="muted">optional · WebVTT</span>
      </label>
      <input
        id="source-subtitle"
        data-focus="source-subtitle"
        type="url"
        autoComplete="off"
        value={subtitle}
        onChange={(e) => setSubtitle(e.target.value)}
        placeholder="https://your-media-host/subtitles.vtt"
      />
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <Button
          id="source-play"
          className="primary"
          disabled={!url.trim() || busy}
          onClick={() => submit(false)}
        >
          <PlayIcon />
          {busy ? "Saving…" : "Play / resume"}
        </Button>
        <Button
          id="source-restart"
          disabled={!url.trim() || busy}
          onClick={() => submit(true)}
        >
          Start over
        </Button>
        <Button id="source-cancel" onClick={close}>
          Cancel
        </Button>
      </div>
      <p className="fine-print">
        Saved locally for this {episode ? "episode" : "movie"}. Streams and
        subtitle hosts must allow access from the TV app.
      </p>
    </Modal>
  );
}
export function Player({
  media,
  episode,
  source,
  restart,
  preferences,
  initialProgress,
  back,
  edit,
  report,
  onProgress,
  next,
  onNext,
}: {
  media: Media;
  episode?: Episode;
  source: Source;
  restart: boolean;
  preferences: Preferences;
  initialProgress?: Progress;
  back: () => void;
  edit: () => void;
  report: (m: string) => void;
  onProgress: (p: Progress) => void;
  next?: Episode;
  onNext: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef<Progress | undefined>(undefined);
  const lastSave = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState("");
  const [subtitles, setSubtitles] = useState(preferences.subtitles);
  const [ended, setEnded] = useState(false);
  const [countdown, setCountdown] = useState(15);
  const [cancelledNext, setCancelledNext] = useState(false);
  const surface = useRef<HTMLElement>(null);
  const [chromeShown, setChromeShown] = useState(true);
  const [activity, setActivity] = useState(0);
  const controlsVisible =
    chromeShown || !playing || buffering || !!error || ended;
  const revealControls = () => {
    setChromeShown(true);
    setActivity((value) => value + 1);
  };
  useEffect(() => {
    if (!playing || buffering || error || ended) return;
    const timer = window.setTimeout(() => setChromeShown(false), 3000);
    return () => window.clearTimeout(timer);
  }, [playing, buffering, error, ended, activity]);
  useLayoutEffect(() => {
    if (!controlsVisible) surface.current?.focus({ preventScroll: true });
    else if (document.activeElement === surface.current && !error && !ended)
      focusById("player-toggle");
  }, [controlsVisible, error, ended]);
  useEffect(() => {
    const wake = (event: KeyboardEvent) => {
      if (event.key === "Escape" || [10009, 461, 413].includes(event.keyCode))
        return;
      const navigation =
        event.key === "Enter" ||
        event.key.startsWith("Arrow") ||
        [13, 37, 38, 39, 40].includes(event.keyCode);
      if (!controlsVisible && navigation) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      revealControls();
    };
    document.addEventListener("keydown", wake, true);
    return () => document.removeEventListener("keydown", wake, true);
  }, [controlsVisible]);

  useEffect(() => {
    if (!ended || !next || !preferences.autoplay || cancelledNext) return;
    const timer = setInterval(
      () => setCountdown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [ended, next, preferences.autoplay, cancelledNext]);
  useEffect(() => {
    if (ended && next && countdown === 0 && !cancelledNext && !document.hidden)
      onNext();
  }, [ended, next, countdown, cancelledNext, onNext]);
  const key = playbackKey(media, episode);
  const persist = () => {
    if (latest.current) {
      const value = latest.current;
      void storage
        .setProgress(value)
        .then(() => onProgress(value))
        .catch(() =>
          report("Viewing progress could not be saved on this device."),
        );
    }
  };
  const seek = (delta: number) => {
    const v = video.current;
    if (v && Number.isFinite(v.duration))
      v.currentTime = Math.max(
        0,
        Math.min(v.duration - 0.1, v.currentTime + delta),
      );
  };
  const toggle = () => {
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
  };
  useEffect(() => {
    const v = video.current!;
    const hide = () => {
      if (document.hidden) {
        setCancelledNext(true);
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
    // A source change remounts this player. Save from refs to include the last playback tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const tracks = video.current?.textTracks;
    if (tracks)
      for (let i = 0; i < tracks.length; i++)
        tracks[i].mode = subtitles ? "showing" : "hidden";
  }, [subtitles]);
  const loaded = () => {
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
  };
  return (
    <main
      ref={surface}
      tabIndex={-1}
      data-focus={controlsVisible ? undefined : "player-surface"}
      aria-label="Video player"
      className={`player-page ${controlsVisible ? "" : "controls-hidden"}`}
      onPointerMove={revealControls}
      onPointerDownCapture={revealControls}
    >
      <video
        ref={video}
        src={source.url}
        crossOrigin="anonymous"
        onLoadedMetadata={loaded}
        onCanPlay={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onSeeking={revealControls}
        onVolumeChange={() => {
          setMuted(video.current?.muted || false);
          revealControls();
        }}
        onPlaying={() => {
          revealControls();
          setPlaying(true);
          setBuffering(false);
          setEnded(false);
        }}
        onPause={() => {
          revealControls();
          setPlaying(false);
          persist();
        }}
        onEnded={() => {
          setEnded(true);
          persist();
        }}
        onError={() => {
          setBuffering(false);
          setError(
            "The video could not be loaded. Its URL, codec, or access policy may be unsupported.",
          );
        }}
        onTimeUpdate={() => {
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
          };
          if (Date.now() - lastSave.current > 5000) {
            lastSave.current = Date.now();
            persist();
          }
        }}
      >
        {source.subtitleUrl && (
          <track
            kind="subtitles"
            src={source.subtitleUrl}
            srcLang="en"
            label="External subtitles"
            default={preferences.subtitles}
            onLoad={() => {
              const track = video.current?.textTracks[0];
              if (track) track.mode = subtitles ? "showing" : "hidden";
            }}
          />
        )}
      </video>
      <div className="player-top">
        <Button
          id="player-back"
          className="icon-button"
          onClick={back}
          aria-label="Back to details"
        >
          <ArrowLeft />
        </Button>
        <div>
          <h2>{media.title}</h2>
          <span>
            {episode
              ? `S${episode.season} E${episode.number} · ${episode.title}`
              : "Movie"}
          </span>
        </div>
        <Button
          id="player-source"
          className="icon-button"
          onClick={edit}
          aria-label="Edit media source"
        >
          <Settings2 />
        </Button>
      </div>
      {buffering && !error && (
        <div className="player-buffering" role="status">
          <span className="spinner" />
          Loading video…
        </div>
      )}
      <div className="player-center">
        <Button
          id="player-rewind"
          className="icon-button"
          onClick={() => seek(-10)}
          aria-label="Rewind 10 seconds"
        >
          <RotateCcw />
          <small>10</small>
        </Button>
        <Button
          id="player-toggle"
          className="play-circle"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? (
            <Pause size={46} fill="currentColor" />
          ) : (
            <Play size={46} fill="currentColor" />
          )}
        </Button>
        <Button
          id="player-forward"
          className="icon-button"
          onClick={() => seek(10)}
          aria-label="Forward 10 seconds"
        >
          <RotateCw />
          <small>10</small>
        </Button>
      </div>
      <div className="player-bottom">
        <div className="timeline">
          <span>{clock(time)}</span>
          <div>
            <i
              style={{ width: `${duration ? (time / duration) * 100 : 0}%` }}
            />
          </div>
          <span>{clock(duration)}</span>
        </div>
        <div className="actions">
          <Button
            id="player-subtitles"
            className={subtitles ? "selected" : ""}
            disabled={!source.subtitleUrl}
            onClick={() => setSubtitles(!subtitles)}
          >
            <Captions />
            Subtitles {subtitles ? "on" : "off"}
          </Button>
          <Button
            id="player-mute"
            onClick={() => {
              const value = !muted;
              setMuted(value);
              if (video.current) video.current.muted = value;
            }}
          >
            {muted ? <VolumeX /> : <Volume2 />}
            {muted ? "Unmute" : "Mute"}
          </Button>
          <span className="fine-print">
            Use ◀ / ▶ controls to seek · Return goes back
          </span>
        </div>
      </div>
      {error && (
        <Modal
          label="Playback interrupted"
          initial="player-retry"
          onClose={back}
        >
          <h2>Playback interrupted</h2>
          <p>{error}</p>
          <p className="muted">Your last saved position will be retained.</p>
          <div className="actions">
            <Button
              id="player-retry"
              className="primary"
              onClick={() => {
                setError("");
                setBuffering(true);
                video.current?.load();
              }}
            >
              Try again
            </Button>
            <Button id="player-edit" onClick={edit}>
              Edit source
            </Button>
            <Button id="player-leave" onClick={back}>
              Back to details
            </Button>
          </div>
        </Modal>
      )}
      {ended && !error && (
        <Modal
          label="Playback finished"
          initial={next && !cancelledNext ? "player-next" : "player-replay"}
          onClose={back}
        >
          <h2>
            {next && !cancelledNext ? "One more episode?" : "That’s a wrap."}
          </h2>
          <p>
            {media.title}
            {episode ? ` · ${episode.title}` : ""}
          </p>
          {next && !cancelledNext && (
            <>
              <p>
                Up next · S{next.season} E{next.number} · {next.title}
              </p>
              {preferences.autoplay && (
                <p className="muted" role="status">
                  Starts in {countdown} seconds
                </p>
              )}
            </>
          )}
          <div className="actions">
            {next && !cancelledNext && (
              <>
                <Button id="player-next" className="primary" onClick={onNext}>
                  Play next
                </Button>
                <Button id="player-stay" onClick={() => setCancelledNext(true)}>
                  Stay here
                </Button>
              </>
            )}
            <Button
              id="player-replay"
              onClick={() => {
                setEnded(false);
                setCountdown(15);
                setCancelledNext(false);
                if (video.current) {
                  video.current.currentTime = 0;
                  toggle();
                }
              }}
            >
              Play again
            </Button>
            <Button id="player-end-back" onClick={back}>
              Back to details
            </Button>
          </div>
        </Modal>
      )}
    </main>
  );
}
