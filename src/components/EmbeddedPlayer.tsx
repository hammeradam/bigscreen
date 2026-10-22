import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, RotateCw, Play } from "lucide-react";
import type { Episode, Media } from "../types";
import { vidsrcUrl } from "../lib/providers";
import { focusById } from "../lib/remote";
import { Button } from "./UI";

export function EmbeddedPlayer({
  media,
  episode,
  back,
  native,
}: {
  media: Media;
  episode?: Episode;
  back: () => void;
  native: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const url = vidsrcUrl(media, episode);
  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, [attempt]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        setSuspended(true);
        setLoaded(false);
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  const reload = () => {
    setSuspended(false);
    setAttempt((value) => value + 1);
    setTimeout(() => focusById("embed-enter"), 0);
  };
  return (
    <main className="embed-page">
      <header className="embed-header">
        <Button
          id="embed-back"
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
            · VidSrc web player · Experimental
          </span>
        </div>
        <Button id="embed-reload" onClick={reload}>
          <RotateCw size={21} />
          Reload
        </Button>
        <Button id="embed-native" onClick={native}>
          Use native player
        </Button>
        <Button
          id="embed-enter"
          className="primary"
          disabled={suspended}
          onClick={() => frame.current?.focus()}
        >
          <Play size={21} />
          Enter player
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
            <Button id="embed-resume" className="primary" onClick={reload}>
              Reload player
            </Button>
          </div>
        ) : (
          <iframe
            key={attempt}
            ref={frame}
            data-focus="embed-frame"
            title={`${media.title} — VidSrc player`}
            src={url}
            tabIndex={0}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setLoaded(true)}
            onError={() => setSlow(true)}
          />
        )}
      </div>
      <footer className="embed-footer">
        <ExternalLink size={18} />
        <span>
          {suspended
            ? "Playback stopped when the app was hidden."
            : !loaded && !slow
              ? "Opening external player…"
              : slow && !loaded
                ? "The provider is taking a while. Try Reload or the native player."
                : "External player page opened. Its own controls, subtitles and ads are managed by VidSrc."}
        </span>
        <span className="embed-limit">
          Progress sync and TV remote support are unverified. App controls
          remain above the player.
        </span>
      </footer>
    </main>
  );
}
