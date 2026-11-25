import { useEffect } from "react";
import { Check, Headphones } from "lucide-react";
import { Button, Modal } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
import type { AudioOption } from "../../lib/audioTracks";
export function AudioMenu({
  tracks,
  selectedId,
  onChoose,
  onClose,
}: {
  tracks: AudioOption[];
  selectedId: string | null;
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  const selected = tracks.findIndex((track) => track.id === selectedId);
  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", back, true);
    const fallback = document.querySelector<HTMLElement>(
      '[data-focus="player-toggle"]',
    );
    return () => {
      window.removeEventListener("keydown", back, true);
      // A manifest update may remove the Audio control while its picker is open.
      setTimeout(() => {
        if (fallback?.isConnected && document.activeElement === document.body)
          fallback.focus();
      }, 0);
    };
  }, [onClose]);
  return (
    <Modal
      label="Audio"
      initial={`audio-option-${Math.max(0, selected)}`}
      onClose={onClose}
    >
      <div className="playback-dialog-heading">
        <Headphones aria-hidden="true" />
        <h2>Audio</h2>
      </div>
      <div className="subtitle-options" role="group" aria-label="Audio track">
        {tracks.map((track, index) => (
          <Button
            key={track.id}
            id={`audio-option-${index}`}
            className={track.id === selectedId ? "primary" : ""}
            aria-pressed={track.id === selectedId}
            onClick={() => onChoose(track.id)}
          >
            <span>{track.label}</span>
            {track.id === selectedId && <Check aria-hidden="true" />}
          </Button>
        ))}
      </div>
    </Modal>
  );
}
