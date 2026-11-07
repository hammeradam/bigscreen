import { useEffect, useRef, useState } from "react";
import { messageOf } from "../../lib/errors";
import type { Episode, Media, Source } from "../../types";
import { playbackKey } from "../../types";
import { storage } from "../../lib/storage";
import { validateMediaUrl } from "../../lib/media";
import { focusById } from "../../lib/remote";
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
  const [invalidField, setInvalidField] = useState<"video" | "subtitle" | null>(
    null,
  );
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
  const clearFieldError = (field: "video" | "subtitle") => {
    if (invalidField !== field) return;
    setInvalidField(null);
    setError("");
  };
  const flagInvalid = (field: "video" | "subtitle", reason: unknown) => {
    setInvalidField(field);
    setError(messageOf(reason, "Enter a compatible HTTPS URL."));
    focusById(field === "video" ? "source-url" : "source-subtitle");
  };
  const submit = async (restart: boolean) => {
    if (busy) return;
    setError("");
    setInvalidField(null);
    let videoUrl: string;
    let subtitleUrl: string | undefined;
    try {
      videoUrl = validateMediaUrl(url);
    } catch (reason) {
      flagInvalid("video", reason);
      return;
    }
    try {
      subtitleUrl = subtitle.trim() ? validateMediaUrl(subtitle) : undefined;
    } catch (reason) {
      flagInvalid("subtitle", reason);
      return;
    }
    setBusy(true);
    try {
      const source = {
        key: playbackKey(media, episode),
        url: videoUrl,
        subtitleUrl,
      };
      await storage.setSource(source);
      if (active.current) start(source, restart);
    } catch (e) {
      if (!active.current) return;
      const message = messageOf(e, "The playback source could not be saved.");
      setError(message);
      report(message);
    } finally {
      if (active.current) setBusy(false);
    }
  };
  const errorMessage = error ? (
    <p id="source-error" className="error-text source-field-error" role="alert">
      {error}
    </p>
  ) : null;
  return (
    <Modal label="Playback source" initial="source-url" onClose={close}>
      <div className="eyebrow">YOUR PLAYBACK SOURCE</div>
      <h2>{media.title}</h2>
      {episode && (
        <p>
          S{episode.season} E{episode.number} · {episode.title}
        </p>
      )}
      <p id="source-help">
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
        required
        aria-invalid={invalidField === "video"}
        aria-describedby={
          invalidField === "video" ? "source-error" : "source-help"
        }
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          clearFieldError("video");
        }}
        placeholder="https://your-media-host/movie.mp4"
      />
      {invalidField === "video" && errorMessage}
      <label htmlFor="source-subtitle">
        Subtitle URL <span className="muted">optional · WebVTT</span>
      </label>
      <input
        id="source-subtitle"
        data-focus="source-subtitle"
        type="url"
        autoComplete="off"
        aria-invalid={invalidField === "subtitle"}
        aria-describedby={
          invalidField === "subtitle" ? "source-error" : undefined
        }
        value={subtitle}
        onChange={(e) => {
          setSubtitle(e.target.value);
          clearFieldError("subtitle");
        }}
        placeholder="https://your-media-host/subtitles.vtt"
      />
      {invalidField !== "video" && errorMessage}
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
