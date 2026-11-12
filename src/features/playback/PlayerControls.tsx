import { useHoldSeek } from "./useHoldSeek";
import { useEffect, useState } from "react";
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
import type { Episode, Media, Source } from "../../types";
import { clock } from "../../lib/media";
import { Button } from "../../components/UI";
export function PlayerControls({
  media,
  episode,
  source,
  playing,
  muted,
  time,
  duration,
  buffered,
  buffering,
  error,
  subtitles,
  capturedSubtitles,
  back,
  edit,
  seek,
  seekTo,
  getSeekTime,
  onSeekActivity,
  toggle,
  onToggleSubtitles,
  onOpenSubtitles,
  onToggleMute,
}: {
  media: Media;
  episode?: Episode;
  source: Source;
  playing: boolean;
  muted: boolean;
  time: number;
  duration: number;
  buffered: number;
  buffering: boolean;
  error: string;
  subtitles: boolean;
  capturedSubtitles?: string[];
  back: () => void;
  edit: () => void;
  seek: (delta: number) => void;
  seekTo: (target: number) => void;
  getSeekTime: () => number;
  onSeekActivity: () => void;
  toggle: () => void;
  onToggleSubtitles: () => void;
  onOpenSubtitles: () => void;
  onToggleMute: () => void;
}) {
  const [flash, setFlash] = useState(0);
  const [flashRevision, setFlashRevision] = useState(0);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(0), 900);
    return () => clearTimeout(timer);
  }, [flash, flashRevision]);
  const jump = (delta: number) => {
    seek(delta);
    setFlash(delta);
    setFlashRevision((value) => value + 1);
  };
  const hold = useHoldSeek({
    getTime: getSeekTime,
    duration,
    jump,
    commit: seekTo,
    activity: onSeekActivity,
  });
  const shownTime = hold.preview?.target ?? time;
  const percent = duration
    ? Math.max(0, Math.min(100, (shownTime / duration) * 100))
    : 0;
  return (
    <>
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
          aria-label={
            source.playlist || source.dash || source.hls
              ? `Open ${source.captureProvider === "vidy" ? "Vidy" : source.captureProvider === "vidlink" ? "VidLink" : "VidSrc"}`
              : "Edit media source"
          }
        >
          <Settings2 />
        </Button>
      </div>
      {buffering && !error && (
        <div className="player-buffering" role="status">
          <span className="spinner" aria-hidden="true" />
          Buffering…
        </div>
      )}
      <div className="player-center">
        <Button
          id="player-rewind"
          className="icon-button"
          onClick={() => jump(-10)}
          onKeyDown={(event) => {
            if (event.keyCode === 13 || event.keyCode === 32)
              hold.start(event, -1);
          }}
          onKeyUp={(event) => {
            if (event.keyCode === 13 || event.keyCode === 32)
              event.preventDefault();
          }}
          onBlur={hold.stop}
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
          onClick={() => jump(10)}
          onKeyDown={(event) => {
            if (event.keyCode === 13 || event.keyCode === 32)
              hold.start(event, 1);
          }}
          onKeyUp={(event) => {
            if (event.keyCode === 13 || event.keyCode === 32)
              event.preventDefault();
          }}
          onBlur={hold.stop}
          aria-label="Forward 10 seconds"
        >
          <RotateCw />
          <small>10</small>
        </Button>
      </div>
      <div className="player-bottom">
        <div
          id="player-timeline"
          className="timeline"
          data-focus="player-timeline"
          role="slider"
          tabIndex={0}
          aria-label="Playback position"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(shownTime)}
          aria-valuetext={`${clock(shownTime)} of ${clock(duration)}`}
          onBlur={hold.stop}
          onKeyDown={(event) => {
            if (event.keyCode !== 37 && event.keyCode !== 39) return;
            hold.start(event, event.keyCode === 37 ? -1 : 1);
          }}
        >
          <span>{clock(shownTime)}</span>
          <div className="player-track">
            <i
              className="player-buffered"
              style={{
                width: `${duration ? Math.min(100, (buffered / duration) * 100) : 0}%`,
              }}
            />
            <i style={{ width: `${percent}%` }} />
            <b className="player-thumb" style={{ left: `${percent}%` }} />
            <span
              className={`player-time-bubble ${flash || hold.preview ? "is-seeking" : ""}`}
              style={{
                left: `clamp(2.5rem, ${percent}%, calc(100% - 2.5rem))`,
              }}
              aria-hidden="true"
            >
              {hold.preview
                ? `${hold.preview.delta >= 0 ? "+" : "−"}${clock(Math.abs(hold.preview.delta))} · `
                : flash
                  ? `${flash > 0 ? "+" : "−"}${Math.abs(flash)}s · `
                  : ""}
              {clock(shownTime)}
              {hold.preview && (
                <small className="seek-release-hint">Release to seek</small>
              )}
            </span>
          </div>
          <span>{clock(duration)}</span>
        </div>
        <div className="actions">
          <Button
            id="player-subtitles"
            className={subtitles ? "selected" : ""}
            aria-pressed={subtitles}
            aria-haspopup={capturedSubtitles?.length ? "dialog" : undefined}
            disabled={!source.subtitleUrl && !capturedSubtitles?.length}
            onClick={
              capturedSubtitles?.length ? onOpenSubtitles : onToggleSubtitles
            }
          >
            <Captions />
            Subtitles {subtitles ? "on" : "off"}
          </Button>
          <Button id="player-mute" aria-pressed={muted} onClick={onToggleMute}>
            {muted ? <VolumeX /> : <Volume2 />}
            {muted ? "Unmute" : "Mute"}
          </Button>
          <span
            className="player-remaining"
            aria-label={`${clock(Math.max(0, duration - time))} remaining`}
          >
            −{clock(Math.max(0, duration - time))}
          </span>
        </div>
      </div>
    </>
  );
}
