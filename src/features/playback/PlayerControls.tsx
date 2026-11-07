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
  buffering,
  error,
  subtitles,
  back,
  edit,
  seek,
  toggle,
  onToggleSubtitles,
  onToggleMute,
}: {
  media: Media;
  episode?: Episode;
  source: Source;
  playing: boolean;
  muted: boolean;
  time: number;
  duration: number;
  buffering: boolean;
  error: string;
  subtitles: boolean;
  back: () => void;
  edit: () => void;
  seek: (delta: number) => void;
  toggle: () => void;
  onToggleSubtitles: () => void;
  onToggleMute: () => void;
}) {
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
          aria-label="Edit media source"
        >
          <Settings2 />
        </Button>
      </div>
      {buffering && !error && (
        <div className="player-buffering" role="status">
          <span className="spinner" aria-hidden="true" />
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
            aria-pressed={subtitles}
            disabled={!source.subtitleUrl}
            onClick={onToggleSubtitles}
          >
            <Captions />
            Subtitles {subtitles ? "on" : "off"}
          </Button>
          <Button id="player-mute" aria-pressed={muted} onClick={onToggleMute}>
            {muted ? <VolumeX /> : <Volume2 />}
            {muted ? "Unmute" : "Mute"}
          </Button>
          <span className="fine-print">
            Use ◀ / ▶ controls to seek · Return goes back
          </span>
        </div>
      </div>
    </>
  );
}
