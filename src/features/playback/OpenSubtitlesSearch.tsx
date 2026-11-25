import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Search,
  Settings2,
} from "lucide-react";
import { Button } from "../../components/UI";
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
  onBack,
}: {
  media: Media;
  episode?: Episode;
  language: string;
  onLoad: (download: SubtitleDownload, signal: AbortSignal) => Promise<void>;
  onBack: () => void;
}) {
  const [language, setLanguage] = useState(() =>
    subtitleSearchLanguage(initialLanguage),
  );
  const [results, setResults] = useState<OpenSubtitleResult[] | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [view, setView] = useState<"search" | "languages" | "setup">("search");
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
    if (view === "search") {
      onBack();
      return;
    }
    setupLifetime.current.abort();
    setView("search");
    requestAnimationFrame(() =>
      focusById(view === "languages" ? "opensubs-language" : "opensubs-setup"),
    );
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      back();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  const search = async () => {
    if (busy) return;
    const signal = lifetime.current.signal;
    setOperation("Searching OpenSubtitles…");
    setMessage("");
    setResults(null);
    requestAnimationFrame(() => focusById("opensubs-back"));
    let target = "opensubs-search";
    try {
      const response = await openSubtitlesRequest<{
        results: OpenSubtitleResult[];
      }>(
        "search",
        {
          type: media.type,
          id: media.id,
          season: episode?.season,
          episode: episode?.number,
          language,
        },
        signal,
      );
      if (!signal.aborted) {
        setResults(response.results);
        if (response.results.length) target = "opensubs-result-0";
      }
    } catch (error) {
      if (!signal.aborted) setMessage((error as Error).message);
    } finally {
      if (!signal.aborted) {
        setOperation(null);
        requestAnimationFrame(() => {
          if (!signal.aborted) focusById(target);
        });
      }
    }
  };
  const load = async (result: OpenSubtitleResult, index: number) => {
    if (busy) return;
    const signal = lifetime.current.signal;
    setOperation(`Loading ${result.label}…`);
    setMessage("");
    requestAnimationFrame(() => focusById("opensubs-back"));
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
        requestAnimationFrame(() => {
          if (!signal.aborted) focusById(`opensubs-result-${index}`);
        });
      }
    }
  };
  return (
    <div className="opensubtitles-search">
      <h3 className="subtitle-section-title">
        {view === "languages"
          ? "Choose a language"
          : view === "setup"
            ? "OpenSubtitles setup"
            : "Find subtitles"}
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
                setResults(null);
                setMessage("");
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
        <OpenSubtitlesSetup
          signal={setupLifetime.current.signal}
          onSaved={() => {
            if (setupLifetime.current.signal.aborted) return;
            setView("search");
            setMessage("");
            requestAnimationFrame(() => focusById("opensubs-search"));
          }}
        />
      ) : (
        <>
          <Button
            id="opensubs-language"
            className="subtitle-language-control"
            aria-label={`Subtitle language, ${subtitleLanguageName(language)}`}
            aria-expanded="false"
            disabled={busy}
            onClick={() => {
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
          <Button
            id="opensubs-search"
            className="primary"
            disabled={busy}
            onClick={() => void search()}
          >
            <Search aria-hidden="true" /> Search subtitles
          </Button>
          {results === null && !busy && !message && (
            <p className="subtitle-hint">
              Choose your language, then search for this{" "}
              {episode ? "episode" : "movie"}. Select a release that matches
              your video.
            </p>
          )}
          <div
            className="subtitle-search-feedback"
            role="status"
            aria-live="polite"
          >
            {operation ||
              (results?.length === 0
                ? "No subtitles found in this language."
                : results
                  ? `${results.length} ${results.length === 1 ? "subtitle" : "subtitles"} found · ${subtitleLanguageName(language)}`
                  : "")}
          </div>
          {message && (
            <p className="subtitle-error" role="alert">
              {message}
            </p>
          )}
          {!!results?.length && (
            <div
              className="subtitle-options subtitle-track-list subtitle-results"
              aria-label="Search results"
              role="group"
              aria-busy={busy}
            >
              {results.map((result, index) => (
                <Button
                  key={result.fileId}
                  id={`opensubs-result-${index}`}
                  aria-label={`${subtitleLanguageName(result.language)} · ${result.label}`}
                  disabled={busy}
                  onClick={() => void load(result, index)}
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
              disabled={busy}
              onClick={() => {
                setupLifetime.current = new AbortController();
                setView("setup");
                setMessage("");
                requestAnimationFrame(() => focusById("opensubs-key"));
              }}
            >
              <Settings2 aria-hidden="true" /> Setup
            </Button>
          </div>
        </>
      )}
      <Button id="opensubs-back" className="subtitle-back" onClick={back}>
        <ArrowLeft aria-hidden="true" />
        {view === "search" ? "Back to subtitles" : "Back to search"}
      </Button>
    </div>
  );
}
