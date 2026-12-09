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
  onClose,
}: {
  labels: string[];
  media: Media;
  episode?: Episode;
  language: string;
  onLoad: (download: SubtitleDownload, signal: AbortSignal) => Promise<void>;
  selected: string | null;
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
        className="subtitle-popup-dismiss"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        id="subtitle-popup"
        className="subtitle-experience subtitle-popup"
        aria-label="Subtitles"
        data-focus-scope={subview === "setup" ? undefined : ""}
      >
        <div className="subtitle-popup-heading">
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
