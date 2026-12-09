import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Settings2 } from "lucide-react";
import { Button, Modal } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
import { focusById } from "../../lib/remote";
import {
  openSubtitlesRequest,
  type OpenSubtitleResult,
  type SubtitleDownload,
} from "../../lib/openSubtitles";
import type { Episode, Media } from "../../types";
import { OpenSubtitlesSetup } from "./OpenSubtitlesSetup";
import {
  subtitleLanguages,
  subtitleLanguageName,
  subtitleSearchLanguage,
} from "./subtitleLanguages";

export function OpenSubtitlesSearch({
  media,
  episode,
  language: initialLanguage,
  onLoad,
  view,
  setView,
}: {
  media: Media;
  episode?: Episode;
  language: string;
  onLoad: (download: SubtitleDownload, signal: AbortSignal) => Promise<void>;
  view: "search" | "languages" | "setup";
  setView: (view: "search" | "languages" | "setup") => void;
}) {
  const [language, setLanguage] = useState(() =>
    subtitleSearchLanguage(initialLanguage),
  );
  const [matches, setMatches] = useState<OpenSubtitleResult[] | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [searchFailed, setSearchFailed] = useState(false);
  const lifetime = useRef(new AbortController());
  const setupLifetime = useRef(new AbortController());
  const busy = operation !== null;
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => {
      controller.abort();
      setupLifetime.current.abort();
    };
  }, []);
  const back = () => {
    setupLifetime.current.abort();
    setView("search");
    requestAnimationFrame(() =>
      focusById(view === "languages" ? "opensubs-language" : "opensubs-setup"),
    );
  };
  useEffect(() => {
    if (view === "search") return;
    const onKey = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      back();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  const { type, id } = media;
  const season = episode?.season;
  const episodeNumber = episode?.number;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setMessage("");
    setMatches(null);
    setSearchFailed(false);
    void openSubtitlesRequest<{ results: OpenSubtitleResult[] }>(
      "search",
      { type, id, season, episode: episodeNumber, language },
      signal,
    )
      .then((response) => {
        if (!signal.aborted) setMatches(response.results);
      })
      .catch((error: Error) => {
        if (signal.aborted) return;
        setMessage(error.message);
        setSearchFailed(true);
      });
    return () => controller.abort();
  }, [type, id, season, episodeNumber, language, revision]);
  const load = async (result: OpenSubtitleResult) => {
    if (busy) return;
    const signal = lifetime.current.signal;
    setOperation(`Loading ${result.label}…`);
    setMessage("");
    try {
      const response = await openSubtitlesRequest<{ text: string }>(
        "download",
        { fileId: result.fileId },
        signal,
      );
      if (!signal.aborted)
        await onLoad(
          {
            fileId: result.fileId,
            language: result.language,
            label: `OpenSubtitles · ${result.language} · ${result.label}`,
            text: response.text,
          },
          signal,
        );
    } catch (error) {
      if (!signal.aborted) setMessage((error as Error).message);
    } finally {
      if (!signal.aborted) {
        setOperation(null);
      }
    }
  };
  return (
    <div className="opensubtitles-search">
      <h3 className="subtitle-section-title">
        {view === "languages" ? "Choose a language" : "OpenSubtitles"}
      </h3>
      {view === "languages" ? (
        <div
          className="subtitle-options subtitle-track-list subtitle-language-list"
          role="group"
          aria-label="Search language"
        >
          {subtitleLanguages.map(([code, name]) => (
            <Button
              key={code}
              id={`opensubs-lang-${code}`}
              aria-pressed={code === language}
              onClick={() => {
                setLanguage(code);
                setView("search");
                requestAnimationFrame(() => focusById("opensubs-language"));
              }}
            >
              <span>{name}</span>
              {code === language && <Check aria-hidden="true" />}
            </Button>
          ))}
        </div>
      ) : view === "setup" ? (
        <Modal
          label="OpenSubtitles setup"
          initial="opensubs-key"
          onClose={back}
        >
          <h2>OpenSubtitles setup</h2>
          <OpenSubtitlesSetup
            signal={setupLifetime.current.signal}
            onDisconnected={() => setRevision((value) => value + 1)}
            onSaved={() => {
              if (setupLifetime.current.signal.aborted) return;
              back();
              setRevision((value) => value + 1);
            }}
          />
          <Button id="opensubs-setup-back" onClick={back}>
            Back to subtitles
          </Button>
        </Modal>
      ) : (
        <>
          <Button
            id="opensubs-language"
            className="subtitle-language-control"
            aria-label={`Subtitle language, ${subtitleLanguageName(language)}`}
            aria-disabled={busy}
            onClick={() => {
              if (busy) return;
              setView("languages");
              requestAnimationFrame(() => {
                focusById(`opensubs-lang-${language}`);
                document.activeElement?.scrollIntoView({ block: "nearest" });
              });
            }}
          >
            <span className="subtitle-row-copy">
              <small>Subtitle language</small>
              <strong>{subtitleLanguageName(language)}</strong>
            </span>
            <ChevronRight aria-hidden="true" />
          </Button>
          <div
            className="subtitle-search-feedback"
            role="status"
            aria-live="polite"
          >
            {operation ||
              (matches === null && !searchFailed
                ? "Searching OpenSubtitles…"
                : "") ||
              (matches?.length === 0
                ? "No subtitles found in this language."
                : matches
                  ? `${matches.length} ${matches.length === 1 ? "subtitle" : "subtitles"} found · ${subtitleLanguageName(language)}`
                  : "")}
          </div>
          {message && (
            <p className="subtitle-error" role="alert">
              {message}
            </p>
          )}
          {searchFailed &&
            !busy &&
            !message.toLowerCase().includes("setup required") && (
              <Button
                id="opensubs-retry"
                onClick={() => {
                  focusById("opensubs-language");
                  setRevision((value) => value + 1);
                }}
              >
                Retry OpenSubtitles
              </Button>
            )}
          {!!matches?.length && (
            <div
              className="subtitle-options subtitle-track-list subtitle-results"
              aria-label="Search results"
              role="group"
              aria-busy={busy}
            >
              {matches.map((result, index) => (
                <Button
                  key={result.fileId}
                  id={`opensubs-result-${index}`}
                  aria-label={`${subtitleLanguageName(result.language)} · ${result.label}`}
                  aria-disabled={busy}
                  onClick={() => void load(result)}
                >
                  <span className="subtitle-row-copy">
                    <strong>{subtitleLanguageName(result.language)}</strong>
                    <small>{result.label}</small>
                  </span>
                  <ChevronRight aria-hidden="true" />
                </Button>
              ))}
            </div>
          )}
          <div className="subtitle-search-footer">
            <p className="subtitle-attribution">
              Subtitles provided by OpenSubtitles.com
            </p>
            <Button
              id="opensubs-setup"
              className="subtitle-setup-link"
              aria-label="OpenSubtitles setup"
              aria-disabled={busy}
              onClick={() => {
                if (busy) return;
                setupLifetime.current = new AbortController();
                setView("setup");
              }}
            >
              <Settings2 aria-hidden="true" /> Setup
            </Button>
          </div>
        </>
      )}
      {view === "languages" && (
        <Button id="opensubs-back" className="subtitle-back" onClick={back}>
          <ArrowLeft aria-hidden="true" /> Back to subtitles
        </Button>
      )}
    </div>
  );
}
