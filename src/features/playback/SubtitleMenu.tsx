import { useEffect, useState } from "react";
import { ArrowLeft, Captions, Check, ChevronRight, Search } from "lucide-react";
import { Button, Modal } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
import { focusById } from "../../lib/remote";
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
  const [searchOpen, setSearchOpen] = useState(false);
  const closeSearch = () => {
    setSearchOpen(false);
    requestAnimationFrame(() => focusById("subtitle-opensubtitles"));
  };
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
    if (searchOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, searchOpen]);
  return (
    <Modal label="Subtitles" initial={initial} onClose={onClose}>
      <div className="subtitle-experience">
        <div className="playback-dialog-heading">
          <Captions aria-hidden="true" />
          <h2>Subtitles</h2>
        </div>
        <p className="subtitle-context">
          {media.title}
          {episode ? ` · S${episode.season} E${episode.number}` : ""}
        </p>
        {searchOpen ? (
          <OpenSubtitlesSearch
            media={media}
            episode={episode}
            language={language}
            onLoad={onLoad}
            onBack={closeSearch}
          />
        ) : (
          <>
            <div className="subtitle-current">
              <span className="subtitle-eyebrow">Currently showing</span>
              <strong>
                {downloaded
                  ? subtitleLanguageName(downloadedParts[1])
                  : selected || "Off"}
              </strong>
              <span>
                {downloaded
                  ? "From OpenSubtitles"
                  : selected
                    ? "For this video"
                    : "Choose a track below to turn subtitles on."}
              </span>
            </div>
            <h3 className="subtitle-section-title">Available tracks</h3>
            {!labels.length && !downloaded && (
              <p className="subtitle-empty">
                No subtitles supplied for this video.
              </p>
            )}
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
            </div>
            <div className="subtitle-discovery">
              <Button
                id="subtitle-opensubtitles"
                aria-label="Find on OpenSubtitles"
                onClick={() => {
                  setSearchOpen(true);
                  requestAnimationFrame(() => focusById("opensubs-search"));
                }}
              >
                <Search aria-hidden="true" />
                <span className="subtitle-row-copy">
                  <strong>Find on OpenSubtitles</strong>
                  <small>Search another language or release</small>
                </span>
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
            <Button
              id="subtitle-done"
              className="subtitle-back"
              onClick={onClose}
            >
              <ArrowLeft aria-hidden="true" /> Back to video
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
