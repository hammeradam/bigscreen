import { CatalogSkeleton } from "../../components/CatalogSkeleton";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { searchQuery } from "./queries";
import {
  Search as SearchIcon,
  Delete,
  ArrowLeft,
  X,
  Check,
} from "lucide-react";
import type { ViewMemory } from "../../lib/viewMemory";
import type { Media } from "../../types";
import { CatalogClient } from "../../lib/tmdb";
import { focusById } from "../../lib/remote";
import { Button, Card, Empty } from "../../components/UI";
const recentSearchKey = "cinesphere-recent-searches";

function readRecentSearches(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(recentSearchKey) ?? "[]",
    );
    return Array.isArray(saved)
      ? saved
          .filter(
            (value): value is string =>
              typeof value === "string" &&
              value.trim().length > 0 &&
              value.length <= 100,
          )
          .slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function Search({
  client,
  open,
  saved,
  memory,
}: {
  client: CatalogClient;
  open: (media: Media) => void;
  saved: Set<string>;
  memory: ViewMemory;
}) {
  const initial = useRef(memory.search);
  const [recent, setRecent] = useState(readRecentSearches);
  const recalled = useRef<string>();
  const [query, setQuery] = useState(initial.current?.query ?? "");
  const [symbols, setSymbols] = useState(initial.current?.symbols ?? false);
  const [keyboard, setKeyboard] = useState(initial.current?.keyboard ?? true);
  const [debounced, setDebounced] = useState(query.trim());
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const result = useQuery({
    ...searchQuery(client, query.trim()),
    refetchOnMount: !initial.current,
    enabled: !!query.trim() && query.trim() === debounced,
  });
  const loading =
    !!query.trim() && (query.trim() !== debounced || result.isPending);
  const error = query.trim() === debounced ? (result.error?.message ?? "") : "";
  const results = query.trim() ? (result.data ?? []) : [];
  const firstResult = !loading && !error ? results[0] : undefined;
  const firstResultFocus = firstResult
    ? `result-${firstResult.type}-${firstResult.id}`
    : undefined;
  const rightFocus =
    firstResultFocus ??
    (!query.trim() && recent.length ? "recent-search-0" : undefined);
  useEffect(() => {
    if (recalled.current !== query || loading) return;
    recalled.current = undefined;
    if (
      firstResultFocus &&
      document.activeElement?.getAttribute("data-focus") === "search-input"
    )
      focusById(firstResultFocus);
  }, [firstResultFocus, loading, query]);
  useLayoutEffect(() => {
    memory.search = { query, symbols, keyboard };
  }, [memory, query, symbols, keyboard]);
  useEffect(() => {
    const handler = () => {
      if (keyboard) {
        setKeyboard(false);
        setTimeout(() => focusById("search-input"), 0);
      }
    };
    window.addEventListener("close-keyboard", handler);
    return () => window.removeEventListener("close-keyboard", handler);
  }, [keyboard]);
  const keys = symbols
    ? "ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝß&-".split("")
    : "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890".split("");
  const saveRecent = (items: string[]) => {
    setRecent(items);
    try {
      if (items.length)
        localStorage.setItem(recentSearchKey, JSON.stringify(items));
      else localStorage.removeItem(recentSearchKey);
    } catch {
      // The list remains usable on this screen when browser storage is unavailable.
    }
  };
  const remember = (value: string) => {
    const term = value.trim();
    if (!term) return;
    saveRecent(
      [
        term,
        ...recent.filter((item) => item.toLowerCase() !== term.toLowerCase()),
      ].slice(0, 5),
    );
  };
  const finish = () => {
    remember(query);
    setKeyboard(false);
    setTimeout(() => focusById(firstResultFocus ?? "search-input"), 0);
  };
  const change = (value: string) => {
    recalled.current = undefined;
    setQuery(value.slice(0, 100));
  };
  return (
    <main
      className="search-page page"
      data-keyboard-open={keyboard ? "true" : undefined}
    >
      <div className="eyebrow">A WORLD OF STORIES</div>
      <h1>What are you looking for?</h1>
      <div className="search-field">
        <SearchIcon size={30} aria-hidden="true" />
        <input
          data-focus="search-input"
          aria-label="Search movies and TV shows"
          aria-describedby="search-help"
          placeholder="Search movies and TV shows"
          value={query}
          maxLength={100}
          autoComplete="off"
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (keyboard) finish();
            else {
              setKeyboard(true);
              setTimeout(() => focusById(`key-${keys[0]}`), 0);
            }
          }}
        />
        <span className="search-help" id="search-help">
          {keyboard
            ? "Type or use the keyboard below"
            : "OK / Enter to open keyboard"}
        </span>
      </div>
      <div className={`search-layout ${keyboard ? "" : "keyboard-closed"}`}>
        {keyboard && (
          <section className="keyboard" aria-label="On-screen keyboard">
            <div
              className="key-grid"
              role="group"
              aria-label={
                symbols ? "Accented characters" : "Letters and numbers"
              }
            >
              {keys.map((key, index) => (
                <Button
                  key={key}
                  id={`key-${key}`}
                  data-focus-right={
                    (index + 1) % 6 === 0 || index === keys.length - 1
                      ? rightFocus
                      : undefined
                  }
                  onClick={() => change(query + key.toLowerCase())}
                >
                  {key}
                </Button>
              ))}
            </div>
            <div className="keyboard-actions">
              <Button id="key-space" onClick={() => change(query + " ")}>
                Space
              </Button>
              <Button
                id="key-delete"
                onClick={() => change(query.slice(0, -1))}
              >
                <Delete size={23} /> Delete
              </Button>
              <Button
                id="key-clear"
                data-focus-right={rightFocus}
                onClick={() => change("")}
              >
                <X size={22} /> Clear
              </Button>
            </div>
            <div className="keyboard-actions">
              <Button
                id="key-symbols"
                aria-pressed={symbols}
                className={symbols ? "selected" : ""}
                onClick={() => setSymbols(!symbols)}
              >
                <span>Accents</span>
                {symbols && <Check size={20} aria-hidden="true" />}
              </Button>
              <Button
                id="key-done"
                className="primary"
                data-focus-right={rightFocus}
                onClick={finish}
              >
                Done
              </Button>
            </div>
            <p className="remote-hint">
              <ArrowLeft size={18} /> Back closes the keyboard · OK selects a
              key
            </p>
          </section>
        )}
        <section className="search-results" aria-live="polite">
          <h2>
            {query.trim()
              ? `Results for “${query}”`
              : recent.length
                ? "Recent searches"
                : "Find your next favorite"}
          </h2>
          {!loading && !error && !!results.length && (
            <p className="result-count">
              {results.length} {results.length === 1 ? "title" : "titles"} found
            </p>
          )}
          {loading ? (
            <CatalogSkeleton label="Searching the catalog…" />
          ) : error ? (
            <Empty
              title="Search couldn’t load"
              tone="error"
              action={
                <Button id="search-retry" onClick={() => void result.refetch()}>
                  Try again
                </Button>
              }
            >
              {error}
            </Empty>
          ) : results.length ? (
            <div className="results-grid">
              {results.map((media) => (
                <Card
                  key={`${media.type}-${media.id}`}
                  id={`result-${media.type}-${media.id}`}
                  media={media}
                  saved={saved.has(`${media.type}:${media.id}`)}
                  client={client}
                  open={() => {
                    remember(query);
                    open(media);
                  }}
                />
              ))}
            </div>
          ) : !query.trim() && recent.length ? (
            <div className="recent-searches">
              {recent.map((term, index) => (
                <Button
                  key={term}
                  id={`recent-search-${index}`}
                  onClick={() => {
                    remember(term);
                    recalled.current = term;
                    setQuery(term);
                    setKeyboard(false);
                    focusById("search-input");
                  }}
                >
                  {term}
                </Button>
              ))}
              <Button
                id="recent-search-clear"
                onClick={() => {
                  saveRecent([]);
                  focusById("search-input");
                }}
              >
                Clear recent searches
              </Button>
            </div>
          ) : (
            <Empty
              icon={<SearchIcon size={48} />}
              title={
                query
                  ? "No matching titles"
                  : "A title is a good place to start"
              }
            >
              {query
                ? "Try a different title, or clear your search."
                : "Search the TMDB movie and television catalog."}
            </Empty>
          )}
        </section>
      </div>
    </main>
  );
}
