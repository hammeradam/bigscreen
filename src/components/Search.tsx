import { useEffect, useState } from "react";
import { Search as SearchIcon, Delete, ArrowLeft, X } from "lucide-react";
import type { Media } from "../types";
import { CatalogClient } from "../lib/tmdb";
import { focusById } from "../lib/remote";
import { Button, Card, Empty, Loading } from "./UI";
export function Search({
  client,
  open,
  saved,
}: {
  client: CatalogClient;
  open: (media: Media) => void;
  saved: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const [symbols, setSymbols] = useState(false);
  const [keyboard, setKeyboard] = useState(true);
  const [results, setResults] = useState<Media[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    if (!query.trim()) {
      setResults([]);
      setError("");
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      client
        .search(query.trim())
        .then((items) => {
          if (active) {
            setResults(items);
            setError("");
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [client, query, retry]);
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
  const finish = () => {
    setKeyboard(false);
    setTimeout(
      () =>
        focusById(
          results.length
            ? `result-${results[0].type}-${results[0].id}`
            : "search-input",
        ),
      0,
    );
  };
  const change = (value: string) => setQuery(value.slice(0, 100));
  return (
    <main
      className="search-page page"
      data-keyboard-open={keyboard ? "true" : undefined}
    >
      <div className="eyebrow">A WORLD OF STORIES</div>
      <h1>What are you looking for?</h1>
      <button
        data-focus="search-input"
        className="search-field"
        onClick={() => {
          setKeyboard(true);
          setTimeout(() => focusById("key-A"), 0);
        }}
        aria-label="Open search keyboard"
      >
        <SearchIcon size={30} />
        <span className={query ? "" : "muted"}>
          {query || "Movies, series, something extraordinary…"}
        </span>
        <span className="caret" />
      </button>
      <div className={`search-layout ${keyboard ? "" : "keyboard-closed"}`}>
        {keyboard && (
          <section className="keyboard" aria-label="On-screen keyboard">
            <div className="key-grid">
              {keys.map((key) => (
                <Button
                  key={key}
                  id={`key-${key}`}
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
              <Button id="key-clear" onClick={() => change("")}>
                <X size={22} /> Clear
              </Button>
            </div>
            <div className="keyboard-actions">
              <Button id="key-symbols" onClick={() => setSymbols(!symbols)}>
                {symbols ? "ABC / 123" : "ÀÉÖ"}
              </Button>
              <Button id="key-done" className="primary" onClick={finish}>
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
            {query ? `Results for “${query}”` : "Find your next favorite"}
          </h2>
          {loading ? (
            <Loading />
          ) : error ? (
            <Empty
              title="Search couldn’t load"
              action={
                <Button id="search-retry" onClick={() => setRetry(retry + 1)}>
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
                  open={() => open(media)}
                />
              ))}
            </div>
          ) : (
            <Empty
              title={
                query
                  ? "No matching titles"
                  : "A title is a good place to start"
              }
            >
              {query
                ? "Try a different title, or clear your search."
                : client.live
                  ? "Search the TMDB movie and television catalog."
                  : "Try Dune, Interstellar, or The Last of Us in the starter catalog."}
            </Empty>
          )}
        </section>
      </div>
    </main>
  );
}
