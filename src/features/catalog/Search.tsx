import { CatalogSkeleton } from "../../components/CatalogSkeleton";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { homeQuery, searchQuery } from "./queries";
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
  const [keyboardReturn, setKeyboardReturn] = useState(
    initial.current?.symbols ? "key-Å" : "key-F",
  );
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
  const discovery = useQuery({
    ...homeQuery(client),
    enabled: !query.trim(),
    refetchOnMount: false,
    retry: false,
  });
  const loading = query.trim()
    ? query.trim() !== debounced || result.isPending
    : discovery.isPending;
  const error = query.trim() === debounced ? (result.error?.message ?? "") : "";
  const results = query.trim()
    ? (result.data ?? [])
    : (discovery.data?.movies.slice(0, 6) ?? []);
  const firstResult = !loading && !error ? results[0] : undefined;
  const firstResultFocus = firstResult
    ? `${query.trim() ? "result" : "trending"}-${firstResult.type}-${firstResult.id}`
    : undefined;
  const rightFocus =
    (!query.trim() && recent.length ? "recent-search-0" : undefined) ??
    firstResultFocus ??
    (error ? "search-retry" : undefined);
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
          data-focus-down={keyboard ? `key-${keys[0]}` : rightFocus}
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
          <section
            className="keyboard"
            aria-label="On-screen keyboard"
            onFocusCapture={(event) => {
              const id = (event.target as HTMLElement).dataset.focus;
              if (id) setKeyboardReturn(id);
            }}
          >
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
                      ? (rightFocus ?? `key-${key}`)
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
                data-focus-right={rightFocus ?? "key-clear"}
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
                data-focus-right={rightFocus ?? "key-done"}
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
          {!query.trim() && !!recent.length && (
            <section
              className="search-recents"
              aria-labelledby="recent-heading"
            >
              <h2 id="recent-heading">Recent searches</h2>
              <div className="recent-searches">
                {recent.map((term, index) => (
                  <Button
                    key={term}
                    id={`recent-search-${index}`}
                    data-focus-left={
                      index === 0 && keyboard ? keyboardReturn : undefined
                    }
                    data-focus-down={firstResultFocus}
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
                  data-focus-down={firstResultFocus}
                  onClick={() => {
                    saveRecent([]);
                    focusById("search-input");
                  }}
                >
                  Clear recent searches
                </Button>
              </div>
            </section>
          )}
          <h2>
            {query.trim() ? `Results for “${query}”` : "Trending this week"}
          </h2>
          {!!query.trim() && !loading && !error && !!results.length && (
            <p className="result-count">
              {results.length} {results.length === 1 ? "title" : "titles"} found
            </p>
          )}
          {loading ? (
            <CatalogSkeleton
              label={
                query.trim()
                  ? "Searching the catalog…"
                  : "Loading trending titles…"
              }
            />
          ) : error ? (
            <Empty
              title="Search couldn’t load"
              tone="error"
              action={
                <Button
                  id="search-retry"
                  data-focus-left={keyboard ? keyboardReturn : undefined}
                  onClick={() => void result.refetch()}
                >
                  Try again
                </Button>
              }
            >
              {error}
            </Empty>
          ) : results.length ? (
            <div
              className={`results-grid${query.trim() ? "" : " shelf-track search-trending"}`}
              data-scroll-id={!query.trim() ? "search-trending" : undefined}
            >
              {results.map((media, index) => (
                <Card
                  key={`${media.type}-${media.id}`}
                  id={`${query.trim() ? "result" : "trending"}-${media.type}-${media.id}`}
                  focusLeft={
                    keyboard && (query.trim() ? index % 4 === 0 : index === 0)
                      ? keyboardReturn
                      : undefined
                  }
                  focusUp={
                    !query.trim() || index < (keyboard ? 4 : 6)
                      ? !query.trim() && recent.length
                        ? "recent-search-0"
                        : "search-input"
                      : undefined
                  }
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
                : discovery.isError
                  ? "Trending titles are unavailable. You can still search movies and TV shows."
                  : "Search the TMDB movie and television catalog."}
            </Empty>
          )}
        </section>
      </div>
    </main>
  );
}
