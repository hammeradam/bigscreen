import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, RotateCw, Play } from "lucide-react";
import type { Episode, Media } from "../types";
import { focusById } from "../lib/remote";
import { Button } from "./UI";

export function WebPlayer({
  media,
  provider,
  url,
  episode,
  back,
  native,
}: {
  media: Media;
  provider: "cinezo" | "vidsrc";
  url: string;
  episode?: Episode;
  back: () => void;
  native: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const prefix = provider === "vidsrc" ? "embed" : "external";
  const name = provider === "vidsrc" ? "VidSrc" : "Cinezo";
  useEffect(() => {
    if (loaded || suspended) return;
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, [attempt, loaded, suspended]);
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
  useEffect(() => {
    focusById(`${prefix}-${suspended ? "resume" : "enter"}`);
  }, [prefix, suspended, attempt]);
  const reload = () => {
    setLoaded(false);
    setSlow(false);
    setSuspended(false);
    setAttempt((value) => value + 1);
  };
  return (
    <main className="embed-page">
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
            data-focus={`${prefix}-frame`}
            title={`${media.title} — ${name} player`}
            src={url}
            tabIndex={0}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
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
          After Enter player, Back may be handled by the provider. Use your TV’s
          Home button and reopen CineSphere if you cannot return. Native
          playback keeps app remote controls.
        </span>
      </footer>
    </main>
  );
}
