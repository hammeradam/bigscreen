import { useEffect } from "react";
import { Captions, Check, CircleAlert } from "lucide-react";
import type { Episode, Media } from "../../types";
import { Artwork, Button, Modal, PlayIcon } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
export function PlayerModals({
  stream = false,
  streamProvider,
  error,
  ended,
  next,
  cancelledNext,
  autoplay,
  countdown,
  media,
  episode,
  subtitleLabels,
  subtitleSelection,
  subtitleMenuOpen,
  onChooseSubtitle,
  onCloseSubtitles,
  back,
  edit,
  retry,
  onNext,
  onStay,
  onReplay,
}: {
  stream?: boolean;
  streamProvider?: "vidsrc" | "vidlink" | "vidy";
  error: string;
  ended: boolean;
  next?: Episode;
  cancelledNext: boolean;
  autoplay: boolean;
  countdown: number;
  media: Media;
  episode?: Episode;
  subtitleLabels?: string[];
  subtitleSelection: string | null;
  subtitleMenuOpen: boolean;
  onChooseSubtitle: (label: string | null) => void;
  onCloseSubtitles: () => void;
  back: () => void;
  edit: () => void;
  retry: () => void;
  onNext: () => void;
  onStay: () => void;
  onReplay: () => void;
}) {
  return (
    <>
      {subtitleMenuOpen && subtitleLabels?.length ? (
        <SubtitleMenu
          labels={subtitleLabels}
          selected={subtitleSelection}
          onChoose={onChooseSubtitle}
          onClose={onCloseSubtitles}
        />
      ) : null}
      {error && (
        <Modal
          label="Playback interrupted"
          initial="player-retry"
          onClose={back}
        >
          <div className="playback-dialog-heading error">
            <CircleAlert aria-hidden="true" />
            <h2>Playback interrupted</h2>
          </div>
          <p>{media.title}</p>
          <p>{error}</p>
          <p className="muted">Your last saved position will be retained.</p>
          <div className="actions playback-dialog-actions recovery-actions">
            <Button id="player-retry" className="primary" onClick={retry}>
              Try again
            </Button>
            <Button id="player-edit" onClick={edit}>
              {stream
                ? `Open ${streamProvider === "vidy" ? "Vidy" : streamProvider === "vidlink" ? "VidLink" : "VidSrc"}`
                : "Edit source"}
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
          <div className="playback-dialog-heading">
            <Check aria-hidden="true" />
            <h2>
              {next && !cancelledNext ? "One more episode?" : "That’s a wrap."}
            </h2>
          </div>
          <p>
            {media.title}
            {episode ? ` · ${episode.title}` : ""}
          </p>
          {next && !cancelledNext && (
            <section className="up-next-preview" aria-label="Up next">
              <div className="up-next-art card-art" aria-hidden="true">
                <Artwork path={next.still} alt="" />
              </div>
              <div className="up-next-copy">
                <span className="up-next-label">Up next</span>
                <h3 id="up-next-title">{next.title}</h3>
                <p id="up-next-meta">
                  Season {next.season} · Episode {next.number}
                  {next.runtime ? ` · ${next.runtime} min` : ""}
                </p>
                {autoplay && (
                  <p className="up-next-countdown" role="status">
                    Starts in {countdown} seconds
                  </p>
                )}
              </div>
            </section>
          )}
          <div
            className={`actions playback-dialog-actions ${next && !cancelledNext ? "has-next" : ""}`}
          >
            {next && !cancelledNext && (
              <>
                <Button
                  id="player-next"
                  className="primary"
                  aria-describedby="up-next-meta up-next-title"
                  onClick={onNext}
                >
                  <PlayIcon />
                  <span>Play next</span>
                </Button>
                <Button id="player-stay" onClick={onStay}>
                  Stay here
                </Button>
              </>
            )}
            <Button
              id="player-replay"
              className={next && !cancelledNext ? "" : "primary"}
              onClick={onReplay}
            >
              Play again
            </Button>
            <Button id="player-end-back" onClick={back}>
              Back to details
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function SubtitleMenu({
  labels,
  selected,
  onChoose,
  onClose,
}: {
  labels: string[];
  selected: string | null;
  onChoose: (label: string | null) => void;
  onClose: () => void;
}) {
  const index = selected ? labels.indexOf(selected) : -1;
  const initial = index >= 0 ? `subtitle-option-${index}` : "subtitle-off";
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <Modal label="Subtitles" initial={initial} onClose={onClose}>
      <div className="playback-dialog-heading">
        <Captions aria-hidden="true" />
        <h2>Subtitles</h2>
      </div>
      <div
        className="subtitle-options"
        role="group"
        aria-label="Subtitle language"
      >
        <Button
          id="subtitle-off"
          className={selected ? "" : "primary"}
          aria-pressed={!selected}
          onClick={() => onChoose(null)}
        >
          Off
        </Button>
        {labels.map((label, index) => (
          <Button
            key={`${index}-${label}`}
            id={`subtitle-option-${index}`}
            className={selected === label ? "primary" : ""}
            aria-pressed={selected === label}
            onClick={() => onChoose(label)}
          >
            {label}
          </Button>
        ))}
      </div>
    </Modal>
  );
}
