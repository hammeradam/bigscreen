import type { Episode, Media } from "../../types";
import { Button, Modal } from "../../components/UI";
export function PlayerModals({
  error,
  ended,
  next,
  cancelledNext,
  autoplay,
  countdown,
  media,
  episode,
  back,
  edit,
  retry,
  onNext,
  onStay,
  onReplay,
}: {
  error: string;
  ended: boolean;
  next?: Episode;
  cancelledNext: boolean;
  autoplay: boolean;
  countdown: number;
  media: Media;
  episode?: Episode;
  back: () => void;
  edit: () => void;
  retry: () => void;
  onNext: () => void;
  onStay: () => void;
  onReplay: () => void;
}) {
  return (
    <>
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
            <Button id="player-retry" className="primary" onClick={retry}>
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
              {autoplay && (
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
                <Button id="player-stay" onClick={onStay}>
                  Stay here
                </Button>
              </>
            )}
            <Button id="player-replay" onClick={onReplay}>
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
