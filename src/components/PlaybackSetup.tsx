import { useState } from "react";
import type { Preferences } from "../types";
import { isDirectHost } from "../lib/directRemote";
import { Button, Modal } from "./UI";
export function PlaybackSetup({
  current,
  cancel,
  complete,
}: {
  current: Preferences["playbackProvider"];
  cancel: () => void;
  complete: (provider: Preferences["playbackProvider"]) => Promise<void>;
}) {
  const [provider, setProvider] = useState(current);
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      label="Set up playback"
      initial={step === 1 ? `setup-${provider}` : "setup-open"}
      onClose={busy ? () => {} : cancel}
    >
      <h2>Set up playback</h2>
      <p>
        Step {step} of 2 ·{" "}
        {step === 1 ? "Choose how you watch" : "Try your player"}
      </p>
      {step === 1 ? (
        <>
          <p>
            Native playback uses a video URL you provide and saves viewing
            progress. Web players open a third-party page for the title.
          </p>
          <div className="actions">
            {(["native", "cinezo", "vidsrc"] as const).map((value) => (
              <Button
                key={value}
                id={`setup-${value}`}
                aria-pressed={provider === value}
                className={provider === value ? "selected" : ""}
                onClick={() => setProvider(value)}
              >
                {value === "native"
                  ? "Native player"
                  : value === "cinezo"
                    ? "Cinezo"
                    : "VidSrc"}
              </Button>
            ))}
          </div>
          <Button
            id="setup-next"
            className="primary"
            onClick={() => setStep(2)}
          >
            Next
          </Button>
        </>
      ) : (
        <>
          <p>
            {provider === "native"
              ? "Next, add an HTTPS video URL. Play it to check picture and sound. The remote controls pause, seek and subtitles; Back returns to the app."
              : isDirectHost()
                ? "Play opens the provider in full-screen cursor mode. Use arrows or the phone touchpad to move, and OK to select controls. The cursor hides after five idle seconds. Back returns to CineSphere. Third-party players manage their own ads and viewing progress."
                : "Next, open a title to check picture, sound and remote controls. Choose Watch fullscreen for a clear view; Back or OK brings app controls back. Provider page controls are unavailable; use native playback for remote playback controls. Third-party players may show ads; availability and progress saving depend on the provider. Back returns to the app."}
          </p>
          <p>You can change players or repeat this guide in Settings.</p>
          <div className="actions">
            <Button
              id="setup-previous"
              disabled={busy}
              onClick={() => setStep(1)}
            >
              Previous
            </Button>
            <Button
              id="setup-open"
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await complete(provider);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save and try player
            </Button>
          </div>
        </>
      )}
      <Button id="setup-cancel" disabled={busy} onClick={cancel}>
        Cancel
      </Button>
    </Modal>
  );
}
