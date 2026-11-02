import { useEffect, useState } from "react";
import {
  catalogMessage,
  searchCatalog,
  trendingCatalog,
  type CatalogSummary,
} from "../core/catalog";
import type { RemoteActions } from "../useRemote";
import { BrowseDetails } from "./BrowseDetails";

export function Browse({
  mode,
  command,
}: {
  mode: string;
  command: RemoteActions["command"];
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<CatalogSummary | null>(null);

  useEffect(() => {
    let active = true;
    const text = query.trim();
    setLoading(true);
    setMessage("");
    const timer = window.setTimeout(
      () => {
        const load = text.length >= 2 ? searchCatalog(text) : trendingCatalog();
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
  }, [query]);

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
    <section id="browse" aria-label="Browse the TV catalog">
      <label htmlFor="browse-search">Search the TV catalog</label>
      <input
        id="browse-search"
        value={query}
        autoComplete="off"
        placeholder="Search movies and shows"
        onChange={(event) => setQuery(event.target.value)}
      />
      {message && (
        <p className="browse-error" role="status">
          {message}
        </p>
      )}
      {loading && <p>Loading…</p>}
      {!loading && (
        <ul className="browse-results">
          {results.map((item) => (
            <li key={`${item.type}:${item.id}`}>
              <button className="browse-row" onClick={() => setSelected(item)}>
                {item.poster ? (
                  <img src={item.poster} alt="" loading="lazy" />
                ) : (
                  <span className="browse-placeholder" aria-hidden="true" />
                )}
                <span>
                  <strong>{item.title}</strong>
                  <small>
                    {item.year ? `${item.year} · ` : ""}
                    {item.type === "tv" ? "TV show" : "Movie"}
                    {item.rating ? ` · ${item.rating.toFixed(1)}` : ""}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && results.length === 0 && !message && <p>No titles found.</p>}
    </section>
  );
}
