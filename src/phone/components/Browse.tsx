import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  catalogMessage,
  libraryCatalog,
  type LibraryTitle,
  searchCatalog,
  trendingCatalog,
  type CatalogSummary,
} from "../core/catalog";
import type { RemoteActions } from "../useRemote";
import { BrowseDetails } from "./BrowseDetails";
import { Poster } from "./Poster";
import { formatTime } from "../core/playback";
import { Search } from "lucide-react";

export function Browse({
  mode,
  command,
}: {
  mode: string;
  command: RemoteActions["command"];
}) {
  const [source, setSource] = useState<"catalog" | "saved" | "continuing">(
    "catalog",
  );
  const [resumeItem, setResumeItem] = useState<LibraryTitle | null>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (resumeItem) resumeButton.current?.focus();
  }, [resumeItem]);
  const [casting, setCasting] = useState(false);
  const [castFeedback, setCastFeedback] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LibraryTitle[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<CatalogSummary | null>(null);
  const [attempt, setAttempt] = useState(0);
  const region = useRef<HTMLElement>(null);
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const returnTo = useRef<{ key: string; scrollY: number } | null>(null);
  useLayoutEffect(() => {
    if (selected || !returnTo.current) return;
    const { key, scrollY } = returnTo.current;
    returnTo.current = null;
    const target = rows.current.get(key) ?? region.current;
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: scrollY, behavior: "instant" });
  }, [selected]);
  const isSearch = source === "catalog" && query.trim().length >= 2;

  useEffect(() => {
    let active = true;
    const text = query.trim();
    setLoading(true);
    setMessage("");
    const timer = window.setTimeout(
      () => {
        const load =
          source === "catalog"
            ? text.length >= 2
              ? searchCatalog(text)
              : trendingCatalog()
            : libraryCatalog().then((library) => library[source]);
        void load
          .then((items) => {
            if (active) setResults(items);
          })
          .catch((error: unknown) => {
            if (active) {
              setResults([]);
              setMessage(catalogMessage(error));
            }
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      },
      text.length >= 2 ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, attempt, source]);

  const playItem = async (item: LibraryTitle, restart?: boolean) => {
    setCasting(true);
    setCastFeedback(`Sending ${item.title} to TV…`);
    try {
      const sent = await command({
        type: "cast",
        action: "play",
        ...(restart === undefined ? {} : { restart }),
        titleType: item.type,
        titleId: item.id,
        ...(item.type === "tv"
          ? {
              season: item.season ?? 1,
              episode: item.episode ?? 1,
            }
          : {}),
      });
      setCastFeedback(
        sent
          ? `Starting ${item.title} on TV…`
          : `Could not start ${item.title}. Try again.`,
      );
    } catch {
      setCastFeedback(`Could not start ${item.title}. Try again.`);
    } finally {
      setCasting(false);
    }
  };

  if (selected)
    return (
      <BrowseDetails
        summary={selected}
        mode={mode}
        command={command}
        onBack={() => setSelected(null)}
      />
    );

  return (
    <section
      id="browse"
      ref={region}
      tabIndex={-1}
      aria-label="Browse the TV catalog"
      aria-busy={loading}
    >
      <div
        className="layout-switch"
        role="group"
        aria-label="Browse collection"
      >
        {(
          [
            ["catalog", "Catalog"],
            ["saved", "My List"],
            ["continuing", "Continue Watching"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            aria-pressed={source === value}
            onClick={() => {
              if (source === value) return;
              setCastFeedback("");
              setLoading(true);
              setResults([]);
              setSource(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {source !== "catalog" && (
        <button
          className="wide"
          disabled={loading}
          onClick={() => setAttempt((value) => value + 1)}
        >
          Refresh library
        </button>
      )}
      <div hidden={source !== "catalog"}>
        <label htmlFor="browse-search">Search the TV catalog</label>
        <input
          id="browse-search"
          type="search"
          aria-describedby="browse-help"
          autoCapitalize="off"
          spellCheck={false}
          value={query}
          autoComplete="off"
          placeholder="Search movies and shows"
          onChange={(event) => setQuery(event.target.value)}
        />
        <p className="browse-help" id="browse-help">
          {query.trim().length === 1
            ? "Enter at least 2 characters to search. Trending titles are shown below."
            : "Find a title, then choose Play on TV."}
        </p>
      </div>
      <div className="catalog-result-heading">
        <h2>
          {source === "saved"
            ? "My List"
            : source === "continuing"
              ? "Continue Watching"
              : isSearch
                ? "Search results"
                : "Trending now"}
        </h2>
        {!loading && !message && results.length > 0 && (
          <span
            className="catalog-result-count"
            role="status"
            aria-atomic="true"
          >
            {results.length} {results.length === 1 ? "title" : "titles"}{" "}
            {isSearch ? "found" : "to explore"}
          </span>
        )}
      </div>
      {message && (
        <div className="browse-feedback">
          <p className="browse-error" role="status">
            {message}
          </p>
          <button
            className="wide primary"
            disabled={loading}
            onClick={() => {
              region.current?.focus({ preventScroll: true });
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {resumeItem && (
        <section
          className="device-power-confirm"
          role="group"
          aria-label="Continue watching"
          onKeyDown={(event) => {
            if (event.key === "Escape") setResumeItem(null);
          }}
        >
          <p>
            Continue {resumeItem.title} from{" "}
            {formatTime(resumeItem.seconds ?? 0)}?
          </p>
          <button
            ref={resumeButton}
            onClick={() => {
              const item = resumeItem;
              setResumeItem(null);
              void playItem(item, false);
            }}
          >
            Continue watching
          </button>
          <button
            onClick={() => {
              const item = resumeItem;
              setResumeItem(null);
              void playItem(item, true);
            }}
          >
            Start over
          </button>
          <button onClick={() => setResumeItem(null)}>Cancel</button>
        </section>
      )}
      {castFeedback && (
        <p role="status" className="browse-help">
          {castFeedback}
        </p>
      )}
      {loading && (
        <p className="browse-loading" role="status">
          <span className="phone-spinner" aria-hidden="true" /> Loading titles…
        </p>
      )}
      {!loading && !message && results.length > 0 && (
        <ul className="browse-results">
          {results.map((item) => (
            <li key={item.key ?? `${item.type}:${item.id}`}>
              <button
                className="browse-row"
                ref={(node) => {
                  const key = `${item.type}:${item.id}`;
                  if (node) rows.current.set(key, node);
                  else rows.current.delete(key);
                }}
                onClick={() => {
                  returnTo.current = {
                    key: `${item.type}:${item.id}`,
                    scrollY: window.scrollY,
                  };
                  setSelected(item);
                }}
              >
                <Poster src={item.poster} />
                <span>
                  <strong>{item.title}</strong>
                  <small>
                    {item.year ? `${item.year} · ` : ""}
                    {item.type === "tv" ? "TV show" : "Movie"}
                    {item.rating ? ` · ${item.rating.toFixed(1)}` : ""}
                  </small>
                </span>
              </button>
              {source !== "catalog" && (
                <button
                  className="wide"
                  aria-label={`Play ${item.title}${item.episode ? ` season ${item.season} episode ${item.episode}` : ""} on TV`}
                  disabled={casting}
                  onClick={() => {
                    if (
                      source === "continuing" &&
                      (item.seconds ?? 0) > 0 &&
                      (!item.provider || item.positionKnown)
                    )
                      setResumeItem(item);
                    else void playItem(item);
                  }}
                >
                  {item.episode
                    ? `Play S${item.season} E${item.episode} on TV`
                    : "Play on TV"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!loading && results.length === 0 && !message && (
        <div className="browse-empty" role="status">
          <Search size={28} aria-hidden="true" />
          <h3>
            {source !== "catalog"
              ? "No titles in this collection"
              : isSearch
                ? "No titles found"
                : "No trending titles yet"}
          </h3>
          <p>
            {source !== "catalog"
              ? "Save or watch titles on your TV, then refresh your library."
              : isSearch
                ? "Try a different title or check the spelling."
                : "Try searching for a title instead."}
          </p>
        </div>
      )}
    </section>
  );
}
