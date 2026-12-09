import { useEffect, useState } from "react";
import { Captions, Check, X } from "lucide-react";
import { Button } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
import { focusById } from "../../lib/remote";
import { isDirectHost } from "../../platform/runtime";
import type { Episode, Media } from "../../types";
import type { SubtitleDownload } from "../../lib/openSubtitles";
import { OpenSubtitlesSearch } from "./OpenSubtitlesSearch";
import { subtitleLanguageName } from "./subtitleLanguages";

export function SubtitleMenu({
  labels,
  media,
  episode,
  language,
  onLoad,
  selected,
  onChoose,
  timing,
  onClose,
}: {
  labels: string[];
  media: Media;
  episode?: Episode;
  language: string;
  onLoad: (download: SubtitleDownload, signal: AbortSignal) => Promise<void>;
  selected: string | null;
  timing?: { offset: number; adjust: (delta: number | null) => void };
  onChoose: (label: string | null) => void;
  onClose: () => void;
}) {
  const [subview, setSubview] = useState<"search" | "languages" | "setup">(
    "search",
  );
  const downloaded =
    selected?.startsWith("OpenSubtitles · ") && !labels.includes(selected);
  const downloadedParts = downloaded ? (selected?.split(" · ") ?? []) : [];
  const index = selected ? labels.indexOf(selected) : -1;
  const initial = downloaded
    ? "subtitle-downloaded"
    : index >= 0
      ? `subtitle-option-${index}`
      : "subtitle-off";
  useEffect(() => {
    return () => {
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('[data-focus="player-subtitles"]')
          ?.focus(),
      );
    };
  }, []);
  useEffect(() => {
    focusById(initial);
  }, [initial]);
  useEffect(() => {
    if (subview !== "search") return;
    const onKey = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, subview]);
  return (
    <>
      <div
        className="player-popup-dismiss"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        id="subtitle-popup"
        className="subtitle-experience player-popup"
        aria-label="Subtitles"
        data-focus-scope={subview === "setup" ? undefined : ""}
      >
        <div className="player-popup-heading">
          <Captions aria-hidden="true" />
          <h2>Subtitles</h2>
          <Button
            id="subtitle-done"
            className="icon-button"
            aria-label="Close subtitles"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div
          className="subtitle-options subtitle-track-list"
          role="group"
          aria-label="Subtitle language"
        >
          <Button
            id="subtitle-off"
            aria-pressed={!selected}
            aria-label="Off"
            onClick={() => onChoose(null)}
          >
            <span className="subtitle-row-copy">
              <strong>Off</strong>
            </span>
            {!selected && <Check aria-hidden="true" />}
          </Button>
          {labels.map((label, index) => (
            <Button
              key={`${index}-${label}`}
              id={`subtitle-option-${index}`}
              aria-label={label}
              aria-pressed={selected === label}
              onClick={() => onChoose(label)}
            >
              <span className="subtitle-row-copy">
                <strong>{label}</strong>
              </span>
              {selected === label && <Check aria-hidden="true" />}
            </Button>
          ))}
          {downloaded && (
            <Button
              id="subtitle-downloaded"
              aria-pressed="true"
              onClick={onClose}
            >
              <span className="subtitle-row-copy">
                <strong>{subtitleLanguageName(downloadedParts[1])}</strong>
                <small>
                  OpenSubtitles · {downloadedParts.slice(2).join(" · ")}
                </small>
              </span>
              <Check aria-hidden="true" />
            </Button>
          )}
        </div>
        {timing && subview === "search" && (
          <section aria-label="Subtitle timing">
            <h3>Subtitle timing</h3>
            <p role="status">
              {timing.offset === 0
                ? "Original timing"
                : `${Math.abs(timing.offset / 1000).toFixed(1)} s ${timing.offset < 0 ? "earlier" : "later"}`}
            </p>
            <div className="actions">
              <Button id="subtitle-earlier" onClick={() => timing.adjust(-500)}>
                Earlier
              </Button>
              <Button id="subtitle-later" onClick={() => timing.adjust(500)}>
                Later
              </Button>
              <Button
                id="subtitle-reset-timing"
                onClick={() => timing.adjust(null)}
              >
                Reset
              </Button>
            </div>
          </section>
        )}
        {isDirectHost() && (
          <OpenSubtitlesSearch
            media={media}
            episode={episode}
            language={language}
            onLoad={onLoad}
            view={subview}
            setView={setSubview}
          />
        )}
      </section>
    </>
  );
}
