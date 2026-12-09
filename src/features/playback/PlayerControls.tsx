import { useHoldSeek } from "./useHoldSeek";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Captions,
  Headphones,
  Settings2,
  SkipForward,
} from "lucide-react";
import type { Episode, Media } from "../../types";
import { clock } from "../../lib/media";
import { Button } from "../../components/UI";
import { focusById, focusableElements } from "../../lib/remote";
export function PlayerControls({
  media,
  episode,
  next,
  onNext,
  playing,
  time,
  duration,
  buffered,
  buffering,
  error,
  subtitles,
  subtitleSelection,
  subtitleMenuOpen,
  back,
  onOpenOptions,
  optionsOpen,
  episodeMenuOpen,
  onOpenEpisodes,
  seek,
  seekTo,
  getSeekTime,
  onSeekActivity,
  toggle,
  onOpenSubtitles,
  audioLabel,
  audioMenuOpen,
  onOpenAudio,
}: {
  media: Media;
  episode?: Episode;
  next?: Episode;
  onNext: () => void;
  playing: boolean;
  time: number;
  duration: number;
  buffered: number;
  buffering: boolean;
  error: string;
  subtitles: boolean;
  subtitleSelection: string | null;
  subtitleMenuOpen: boolean;
  back: () => void;
  onOpenOptions: () => void;
  optionsOpen: boolean;
  episodeMenuOpen: boolean;
  onOpenEpisodes: () => void;
  seek: (delta: number) => void;
  seekTo: (target: number) => void;
  getSeekTime: () => number;
  onSeekActivity: () => void;
  toggle: () => void;
  onOpenSubtitles: () => void;
  audioLabel?: string;
  audioMenuOpen: boolean;
  onOpenAudio: () => void;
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
          onBlur={hold.stop}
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
        {episode && (
          <Button
            id="player-episodes"
            className="player-episodes"
            onClick={onOpenEpisodes}
            aria-haspopup="dialog"
            aria-expanded={episodeMenuOpen}
          >
            Episodes
          </Button>
        )}
        <Button
          id="player-source"
          className="icon-button"
          onBlur={hold.stop}
          onClick={onOpenOptions}
          aria-label="Playback options"
          aria-expanded={optionsOpen}
          aria-controls={optionsOpen ? "player-playback-options" : undefined}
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
          onBlur={hold.stop}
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
            if (event.keyCode === 40) {
              event.preventDefault();
              event.stopPropagation();
              const actions =
                event.currentTarget.parentElement?.querySelector(".actions");
              if (actions) focusableElements(actions)[0]?.focus();
              return;
            }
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
        <div
          className="actions"
          onKeyDown={(event) => {
            const code = event.keyCode;
            if (![37, 38, 39].includes(code)) return;
            event.preventDefault();
            event.stopPropagation();
            if (code === 38) {
              focusById("player-timeline");
              return;
            }
            const controls = focusableElements(event.currentTarget);
            const index = controls.indexOf(
              document.activeElement as HTMLElement,
            );
            if (index >= 0) controls[index + (code === 37 ? -1 : 1)]?.focus();
          }}
        >
          <Button
            id="player-subtitles"
            className={`icon-button player-captions ${subtitles ? "is-active" : ""}`}
            aria-label={`Subtitles, ${subtitles ? subtitleSelection || "on" : "off"}`}

            aria-expanded={subtitleMenuOpen}
            onBlur={hold.stop}
            aria-controls={subtitleMenuOpen ? "subtitle-popup" : undefined}
            onClick={onOpenSubtitles}
          >
            <Captions aria-hidden="true" />
          </Button>
          {audioLabel && (
            <Button
              id="player-audio"
              className="icon-button"
              aria-label={`Audio, ${audioLabel}`}
              aria-haspopup="dialog"
              aria-expanded={audioMenuOpen}
              onClick={onOpenAudio}
              onBlur={hold.stop}
            >
              <Headphones aria-hidden="true" />
            </Button>
          )}
          {episode && next && (
            <Button
              id="player-next-episode"
              className="player-next-episode"
              onClick={onNext}
              onBlur={hold.stop}
            >
              <SkipForward aria-hidden="true" />
              <span>Next episode</span>
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
