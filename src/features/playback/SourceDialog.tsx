import { useEffect, useRef, useState } from "react";
import type { Episode, Media, Source } from "../../types";
import { playbackKey } from "../../types";
import { storage } from "../../lib/storage";
import { validateMediaUrl } from "../../lib/media";
import { Button, Modal, PlayIcon } from "../../components/UI";
export function SourceDialog({
  media,
  episode,
  existing,
  onClose,
  start,
  report,
}: {
  media: Media;
  episode?: Episode;
  existing?: Source;
  onClose: () => void;
  start: (source: Source, restart: boolean) => void;
  report: (message: string) => void;
}) {
  const [url, setUrl] = useState(existing?.url || "");
  const [subtitle, setSubtitle] = useState(existing?.subtitleUrl || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const close = () => {
    active.current = false;
    onClose();
  };
  const submit = async (restart: boolean) => {
    if (busy) return;
    try {
      setBusy(true);
      setError("");
      const source = {
        key: playbackKey(media, episode),
        url: validateMediaUrl(url),
        subtitleUrl: subtitle.trim() ? validateMediaUrl(subtitle) : undefined,
      };
      await storage.setSource(source);
      if (active.current) start(source, restart);
    } catch (e) {
      if (!active.current) return;
      const message =
        e instanceof Error
          ? e.message
          : "The playback source could not be saved.";
      setError(message);
      report(message);
    } finally {
      if (active.current) setBusy(false);
    }
  };
  return (
    <Modal label="Playback source" initial="source-url" onClose={close}>
      <div className="eyebrow">YOUR PLAYBACK SOURCE</div>
      <h2>{media.title}</h2>
      {episode && (
        <p>
          S{episode.season} E{episode.number} · {episode.title}
        </p>
      )}
      <p>
        TMDB provides artwork and information, not video streams. Add a
        compatible HTTPS video URL you have access to. MP4 is the initial
        target; codec support varies by TV.
      </p>
      <label htmlFor="source-url">Video URL</label>
      <input
        id="source-url"
        data-focus="source-url"
        type="url"
        autoComplete="off"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://your-media-host/movie.mp4"
      />
      <label htmlFor="source-subtitle">
        Subtitle URL <span className="muted">optional · WebVTT</span>
      </label>
      <input
        id="source-subtitle"
        data-focus="source-subtitle"
        type="url"
        autoComplete="off"
        value={subtitle}
        onChange={(e) => setSubtitle(e.target.value)}
        placeholder="https://your-media-host/subtitles.vtt"
      />
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <Button
          id="source-play"
          className="primary"
          disabled={!url.trim() || busy}
          onClick={() => submit(false)}
        >
          <PlayIcon />
          {busy ? "Saving…" : "Play / resume"}
        </Button>
        <Button
          id="source-restart"
          disabled={!url.trim() || busy}
          onClick={() => submit(true)}
        >
          Start over
        </Button>
        <Button id="source-cancel" onClick={close}>
          Cancel
        </Button>
      </div>
      <p className="fine-print">
        Saved locally for this {episode ? "episode" : "movie"}. Streams and
        subtitle hosts must allow access from the TV app.
      </p>
    </Modal>
  );
}
