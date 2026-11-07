import { Check, Monitor } from "lucide-react";
import { isDirectHost } from "../../platform/runtime";
import type { Preferences } from "../../types";
import { PhoneConnectButton } from "../phone/PhoneConnectButton";
import { Button } from "../../components/UI";
const providerHelp = {
  vidsrc:
    "Opens by title ID without a stream URL, using an unsandboxed, ad-supported external page. Remote control, availability and progress sync are unverified.",
  native:
    "Plays your saved video URL with the TV’s native controls. Add a source from a title’s details before playing.",
  cinezo: "Uses the web-based player with full screen support.",
};
const toggles = [
  [
    "autoplay",
    "Play next episode",
    "Native player only: continue when the next episode has a saved source.",
  ],
  [
    "subtitles",
    "Subtitles by default",
    "Native player only: show the attached WebVTT track.",
  ],
  [
    "largeText",
    "Larger interface text",
    "Increase supporting text throughout the interface.",
  ],
  [
    "reducedMotion",
    "Reduce motion",
    "Remove focus transitions and decorative animation.",
  ],
] as const;
export function PlaybackSettings({
  preferences,
  busy,
  commit,
}: {
  preferences: Preferences;
  busy: boolean;
  commit: (preferences: Preferences) => void;
}) {
  return (
    <section className="settings-panel">
      <div className="panel-heading">
        <Monitor />
        <h2>Playback & accessibility</h2>
      </div>
      <div className="provider-setting">
        <h3>Phone remote</h3>
        <p>
          {isDirectHost()
            ? "Connect a phone on your trusted Wi-Fi to control this TV."
            : "Open this screen inside CineSphere Direct on the TV to connect a phone on your trusted Wi-Fi."}
        </p>
        {isDirectHost() && <PhoneConnectButton />}
      </div>
      <div className="provider-setting">
        <h3 id="settings-provider-label">Playback provider</h3>
        <div
          className="actions"
          role="group"
          aria-labelledby="settings-provider-label"
          aria-describedby="settings-provider-help"
        >
          <Button
            id="settings-provider-vidsrc"
            disabled={busy}
            className={
              preferences.playbackProvider === "vidsrc" ? "selected" : ""
            }
            aria-pressed={preferences.playbackProvider === "vidsrc"}
            onClick={() =>
              commit({ ...preferences, playbackProvider: "vidsrc" })
            }
          >
            VidSrc web player
          </Button>
          <Button
            id="settings-provider-native"
            disabled={busy}
            className={
              preferences.playbackProvider === "native" ? "selected" : ""
            }
            aria-pressed={preferences.playbackProvider === "native"}
            onClick={() =>
              commit({ ...preferences, playbackProvider: "native" })
            }
          >
            Native player
          </Button>
          <Button
            id="settings-provider-cinezo"
            disabled={busy}
            className={
              preferences.playbackProvider === "cinezo" ? "selected" : ""
            }
            aria-pressed={preferences.playbackProvider === "cinezo"}
            onClick={() =>
              commit({ ...preferences, playbackProvider: "cinezo" })
            }
          >
            Cinezo player
          </Button>
        </div>
        <p className="fine-print provider-help" id="settings-provider-help">
          {providerHelp[preferences.playbackProvider]}
        </p>
      </div>
      {toggles.map(([key, label, description]) => (
        <Button
          key={key}
          id={`settings-${key}`}
          className="setting-row"
          aria-pressed={preferences[key]}
          disabled={busy}
          onClick={() => commit({ ...preferences, [key]: !preferences[key] })}
        >
          <span>
            <strong>{label}</strong>
            <small>{description}</small>
          </span>
          <span
            className={`toggle ${preferences[key] ? "on" : ""}`}
            aria-hidden="true"
          >
            {preferences[key] && <Check size={16} />}
          </span>
        </Button>
      ))}
      <div className="setting-language">
        <span id="settings-language-label">Catalog language</span>
        <Button
          id="settings-language"
          aria-labelledby="settings-language-label settings-language-value"
          disabled={busy}
          onClick={() =>
            commit({
              ...preferences,
              language: preferences.language === "en-US" ? "hu-HU" : "en-US",
            })
          }
        >
          <span id="settings-language-value">
            {preferences.language === "en-US" ? "English" : "Magyar"}
          </span>
        </Button>
      </div>
    </section>
  );
}
