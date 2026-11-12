import { providerNames } from "../../lib/providers";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, RotateCw, Play } from "lucide-react";
import { directProviderEvent } from "../../platform/runtime";
import { focusById } from "../../lib/remote";
import { isNavigationKey } from "../../lib/keys";
import { Button } from "../../components/UI";
import type { WebPlayerProps } from "./webPlayerProps";
/** Browser-only iframe fallback for local preview and tests. */
export function BrowserPreviewWebPlayer({
  media,
  provider,
  url,
  episode,
  back,
  native,
}: WebPlayerProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [watching, setWatching] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const prefix = provider === "cinezo" ? "external" : "embed";
  const name = providerNames[provider];
  useEffect(() => {
    if (loaded || suspended) return;
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, [attempt, loaded, suspended]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        setWatching(false);
        setSuspended(true);
        setLoaded(false);
      }
    };
    const suspend = () => {
      if (frame.current) frame.current.src = "about:blank";
      setWatching(false);
      setSuspended(true);
      setLoaded(false);
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener(directProviderEvent, suspend);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener(directProviderEvent, suspend);
    };
  }, []);
  useEffect(() => {
    focusById(`${prefix}-${suspended ? "resume" : "enter"}`);
  }, [prefix, suspended, attempt]);
  useEffect(() => {
    const reclaim = () => {
      if (document.activeElement === frame.current)
        focusById(`${prefix}-${watching ? "controls" : "enter"}`);
    };
    const reveal = (event: KeyboardEvent) => {
      if (!watching || !isNavigationKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) setWatching(false);
    };
    const checkFocus = () => window.setTimeout(reclaim, 0);
    window.addEventListener("blur", checkFocus);
    document.addEventListener("focusin", reclaim);
    document.addEventListener("keydown", reveal, true);
    return () => {
      window.removeEventListener("blur", checkFocus);
      document.removeEventListener("focusin", reclaim);
      document.removeEventListener("keydown", reveal, true);
    };
  }, [prefix, watching]);
  useEffect(() => {
    focusById(
      `${prefix}-${watching ? "controls" : suspended ? "resume" : "enter"}`,
    );
  }, [prefix, watching, suspended]);
  const reload = () => {
    setWatching(false);
    setLoaded(false);
    setSlow(false);
    setSuspended(false);
    setAttempt((value) => value + 1);
  };
  return (
    <main className={`embed-page ${watching && !suspended ? "watching" : ""}`}>
      <header className="embed-header">
        <Button
          id={`${prefix}-back`}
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
              : "Movie"}{" "}
            · {name} web player · Experimental
          </span>
        </div>
        <Button id={`${prefix}-reload`} onClick={reload}>
          <RotateCw size={21} />
          Reload
        </Button>
        <Button id={`${prefix}-native`} onClick={native}>
          Use native player
        </Button>
        <Button
          id={`${prefix}-enter`}
          className="primary"
          disabled={suspended}
          onClick={() => setWatching(true)}
        >
          <Play size={21} />
          Watch fullscreen
        </Button>
      </header>
      <div className="embed-content">
        {suspended ? (
          <div className="empty">
            <h2>External playback was stopped</h2>
            <p>
              Reload the player to continue. This provider does not expose
              resume progress to CineSphere.
            </p>
            <Button
              id={`${prefix}-resume`}
              className="primary"
              onClick={reload}
            >
              Reload player
            </Button>
          </div>
        ) : (
          <iframe
            className={provider === "cinezo" ? "full-screen-iframe" : undefined}
            key={attempt}
            ref={frame}
            title={`${media.title} — ${name} player`}
            src={url}
            tabIndex={-1}
            onFocus={() =>
              focusById(`${prefix}-${watching ? "controls" : "enter"}`)
            }
            style={{ pointerEvents: "none" }}
            allow="autoplay *; fullscreen *; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setLoaded(true)}
            onError={() => {
              setLoaded(false);
              setSlow(true);
            }}
          />
        )}
      </div>
      {watching && !suspended && (
        <Button
          id={`${prefix}-controls`}
          className="watch-controls"
          onClick={() => setWatching(false)}
          aria-label="Show player controls"
        >
          <span>Press Back or OK for controls</span>
        </Button>
      )}
      <footer className="embed-footer">
        <ExternalLink size={18} />
        <span>
          {suspended
            ? "Playback stopped when the app was hidden."
            : !loaded && !slow
              ? "Opening external player…"
              : slow && !loaded
                ? "The provider is taking a while. Try Reload or the native player."
                : `External player page opened. Its own controls, subtitles and ads are managed by ${name}.`}
        </span>
        <span className="embed-limit">
          Back always returns to CineSphere controls. This preview does not
          support interacting with the provider page. Use native playback for
          remote playback controls.
        </span>
      </footer>
    </main>
  );
}
