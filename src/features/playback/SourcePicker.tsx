import { CircleAlert } from "lucide-react";
import { Button, Modal } from "../../components/UI";
import {
  captureProviders,
  providerNames,
  type CaptureProvider,
} from "../../lib/providers";
import type { Episode, Media } from "../../types";

export function SourcePicker({
  media,
  episode,
  error,
  failedProvider,
  failedSources = [],
  onChoose,
  edit,
  retry,
  back,
}: {
  media: Media;
  episode?: Episode;
  error: string;
  failedProvider?: CaptureProvider;
  failedSources?: CaptureProvider[];
  onChoose?: (provider: CaptureProvider) => void;
  edit?: () => void;
  retry: () => void;
  back: () => void;
}) {
  const alternatives = captureProviders.filter(
    (provider) => provider !== failedProvider,
  );
  const untried = alternatives.find(
    (provider) => !failedSources.includes(provider),
  );
  return (
    <Modal
      label="Playback interrupted"
      initial={
        onChoose && untried ? `player-recovery-${untried}` : "player-retry"
      }
      onClose={back}
    >
      <div className="playback-dialog-heading error">
        <CircleAlert aria-hidden="true" />
        <h2>Playback interrupted</h2>
      </div>
      <div className="playback-recovery-copy">
        <p className="resume-title">{media.title}</p>
        {episode && (
          <p className="resume-episode">
            Season {episode.season} · Episode {episode.number}
            {episode.title ? ` · ${episode.title}` : ""}
          </p>
        )}
        <p className="playback-recovery-reason">
          {failedProvider ? `${providerNames[failedProvider]} · ` : ""}
          {error}
        </p>
      </div>
      {onChoose && (
        <div
          className="playback-recovery-sources"
          role="group"
          aria-labelledby="recovery-sources-heading"
        >
          <h3 id="recovery-sources-heading">Choose another source</h3>
          <div className="actions playback-dialog-actions recovery-actions">
            {alternatives.map((provider) => (
              <Button
                key={provider}
                id={`player-recovery-${provider}`}
                onClick={() => onChoose(provider)}
              >
                {providerNames[provider]}
                {failedSources.includes(provider) && " · Already tried"}
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="actions playback-dialog-actions recovery-actions">
        <Button
          id="player-retry"
          className={onChoose ? "" : "primary"}
          onClick={retry}
        >
          Try again
        </Button>
        {edit && (
          <Button id="player-edit" onClick={edit}>
            Edit source
          </Button>
        )}
        <Button id="player-leave" onClick={back}>
          Back to details
        </Button>
      </div>
    </Modal>
  );
}
