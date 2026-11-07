import { useState } from "react";
import { Check } from "lucide-react";
import type { Preferences } from "../../types";
import { isDirectHost } from "../../platform/runtime";
import { Button, Modal } from "../../components/UI";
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
      onClose={cancel}
    >
      <h2>Set up playback</h2>
      <div className="playback-setup-progress" aria-hidden="true">
        <span className="complete" />
        <span className={step === 2 ? "complete" : ""} />
      </div>
      <p className="playback-setup-step">
        Step {step} of 2 ·{" "}
        {step === 1 ? "Choose how you watch" : "Try your player"}
      </p>
      {step === 1 ? (
        <>
          <p>
            Native playback uses a video URL you provide and saves viewing
            progress. Web players open a third-party page for the title.
          </p>
          <div
            className="playback-choices"
            role="group"
            aria-label="Playback provider"
          >
            {(["native", "cinezo", "vidsrc"] as const).map((value) => (
              <Button
                key={value}
                id={`setup-${value}`}
                aria-pressed={provider === value}
                className={`setup-provider ${provider === value ? "selected" : ""}`}
                aria-label={
                  value === "native"
                    ? "Native player"
                    : value === "cinezo"
                      ? "Cinezo"
                      : "VidSrc"
                }
                aria-describedby={`setup-${value}-help`}
                onClick={() => setProvider(value)}
              >
                <span className="choice-title">
                  <strong>
                    {value === "native"
                      ? "Native player"
                      : value === "cinezo"
                        ? "Cinezo"
                        : "VidSrc"}
                  </strong>
                  {provider === value && <Check size={24} aria-hidden="true" />}
                </span>
                <small id={`setup-${value}-help`}>
                  {value === "native"
                    ? "Use your own HTTPS video URL."
                    : "Open an external web player."}
                </small>
              </Button>
            ))}
          </div>
          <div className="actions">
            <Button
              id="setup-next"
              className="primary"
              onClick={() => setStep(2)}
            >
              Next
            </Button>
            <Button id="setup-cancel" onClick={cancel}>
              Cancel
            </Button>
          </div>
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
          <p>You can change your player later in Settings.</p>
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
              {busy ? "Saving…" : "Save and try player"}
            </Button>
            <Button id="setup-cancel" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
