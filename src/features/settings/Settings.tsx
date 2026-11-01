import { useEffect, useRef, useState } from "react";
import { Check, Database, KeyRound, Monitor, ArrowUpRight } from "lucide-react";
import { isDirectHost, launchDirectEdition } from "../../platform/runtime";
import { validateToken } from "../../lib/connection";
import type { Preferences } from "../../types";
import { PhoneConnectButton } from "../phone/PhoneConnectButton";
import { Button } from "../../components/UI";
export function Settings({
  preferences,
  save,
}: {
  preferences: Preferences;
  save: (p: Preferences) => Promise<boolean>;
}) {
  const [token, setToken] = useState(preferences.token);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);
  const commit = async (p: Preferences) => {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setNotice("");
    try {
      if (p.token && p.token !== preferences.token)
        await validateToken(p.token, controller.signal);
      if (controller.signal.aborted) return;
      if (await save(p)) setNotice("Saved on this device.");
    } catch (error) {
      if (controller.signal.aborted) return;
      setNotice(
        error instanceof Error
          ? error.message
          : "Connection failed. Please try again.",
      );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return (
    <main className="settings-page page">
      <div className="eyebrow">MAKE YOURSELF AT HOME</div>
      <h1>Settings</h1>
      <p className="page-description">
        Your cinema. Your preferences. Stored on this TV.
      </p>
      <div className="settings-columns">
        <section className="settings-panel">
          <div className="panel-heading">
            <KeyRound />
            <h2>Connect your catalog</h2>
          </div>
          <p>
            Explore the full TMDB catalog with your personal API Read Access
            Token. Disconnecting returns you to guided setup.
          </p>
          <label htmlFor="token">TMDB Read Access Token</label>
          <input
            id="token"
            data-focus="settings-token"
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste your TMDB bearer token"
            spellCheck={false}
          />
          <p className="fine-print">
            The token is stored in IndexedDB on this device and sent only to
            TMDB. Client-side storage cannot keep it secret from someone with
            access to the app.
          </p>
          <div className="actions">
            <Button
              id="settings-connect"
              className="primary"
              disabled={busy}
              onClick={() => commit({ ...preferences, token: token.trim() })}
            >
              {busy ? "Saving…" : token ? "Save connection" : "Disconnect"}
            </Button>
            {preferences.token && (
              <Button
                id="settings-disconnect"
                disabled={busy}
                onClick={() => {
                  setToken("");
                  void commit({ ...preferences, token: "" });
                }}
              >
                Disconnect
              </Button>
            )}
          </div>
          <span
            className={`connection-status ${preferences.token ? "live" : ""}`}
          >
            <i />
            {preferences.token ? "TMDB configured" : "Connection required"}
          </span>
        </section>
        <section className="settings-panel">
          <div className="panel-heading">
            <Monitor />
            <h2>Playback & accessibility</h2>
          </div>
          {isDirectHost() && (
            <div className="provider-setting">
              <h3>Phone remote</h3>
              <p>Connect a phone on your trusted Wi-Fi to control this TV.</p>
              <PhoneConnectButton />
            </div>
          )}
          {!isDirectHost() && (
            <div className="provider-setting">
              <h3>Phone remote</h3>
              <p>
                Use CineSphere Direct on Tizen 9 or newer to connect a phone on
                your trusted Wi-Fi. The Direct edition stores its own settings.
              </p>
              <Button
                id="settings-direct"
                onClick={() => {
                  void launchDirectEdition().catch((error) =>
                    setNotice(
                      error instanceof Error
                        ? error.message
                        : "Direct edition could not open.",
                    ),
                  );
                }}
              >
                Open CineSphere Direct
              </Button>
            </div>
          )}
          <div className="provider-setting">
            <label>Playback provider</label>
            <div className="actions">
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
            <p className="fine-print">
              VidSrc opens by title ID without a stream URL. It uses an
              unsandboxed, ad-supported external page. Remote control,
              availability and progress sync are unverified. Native playback
              uses your saved video URL. Cinezo player uses the web-based player
              with full screen support.
            </p>
          </div>
          {(
            [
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
            ] as const
          ).map(([key, label, description]) => (
            <Button
              key={key}
              id={`settings-${key}`}
              className="setting-row"
              disabled={busy}
              onClick={() =>
                commit({ ...preferences, [key]: !preferences[key] })
              }
            >
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              <span
                className={`toggle ${preferences[key] ? "on" : ""}`}
                aria-label={preferences[key] ? "On" : "Off"}
              >
                {preferences[key] && <Check size={16} />}
              </span>
            </Button>
          ))}
          <div className="setting-language">
            <span>Catalog language</span>
            <Button
              id="settings-language"
              disabled={busy}
              onClick={() =>
                commit({
                  ...preferences,
                  language:
                    preferences.language === "en-US" ? "hu-HU" : "en-US",
                })
              }
            >
              {preferences.language === "en-US" ? "English" : "Magyar"}
            </Button>
          </div>
        </section>
      </div>
      <div className="settings-bottom">
        <span>
          <Database size={20} /> Saved titles, viewing progress and settings
          stay on this device.
        </span>
        <span role="status">{notice}</span>
      </div>
      <section className="credits">
        <h2>
          About CineSphere <span>0.1.0 · React / Tizen</span>
        </h2>
        <p>
          This product uses the TMDB API but is not endorsed or certified by
          TMDB.
        </p>
        <a
          data-focus="tmdb-credit"
          href="https://www.themoviedb.org"
          target="_blank"
          rel="noreferrer"
          className="tmdb-link"
        >
          <img src="./tmdb.svg" alt="The Movie Database" />
          <ArrowUpRight size={18} />
        </a>
        <p className="fine-print">
          Artwork and metadata: TMDB. VidSrc is a separate third-party service;
          its availability and playback behavior are outside CineSphere’s
          control. Native playback uses your own compatible HTTPS video URL.
        </p>
      </section>
    </main>
  );
}
