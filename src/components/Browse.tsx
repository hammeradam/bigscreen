import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { ViewMemory, BrowseData } from "../lib/viewMemory";
import { mediaKey, type Media, type MediaType } from "../types";
import { CatalogClient, type DiscoverSort, type Genre } from "../lib/tmdb";
import { focusById } from "../lib/remote";
import { Button, Card, Empty, Loading } from "./UI";

const sorts: [DiscoverSort, string][] = [
  ["popular", "Popular"],
  ["newest", "Newest"],
  ["oldest", "Oldest"],
  ["rating", "Highest rated"],
];
type Props = {
  type: MediaType;
  client: CatalogClient;
  open: (media: Media) => void;
  saved: Set<string>;
  memory: ViewMemory;
};
export function Browse({ type, client, open, saved, memory }: Props) {
  const initial = useRef(memory.browse);
  const [genre, setGenre] = useState<number | undefined>(
    initial.current?.genre,
  );
  const [sort, setSort] = useState<DiscoverSort>(
    initial.current?.sort ?? "popular",
  );
  const [genres, setGenres] = useState<Genre[]>(initial.current?.genres ?? []);
  const [genreError, setGenreError] = useState(false);
  const [genreAttempt, setGenreAttempt] = useState(0);
  useLayoutEffect(() => {
    memory.browse = { genre, sort, genres };
  }, [memory, genre, sort, genres]);
  useEffect(() => {
    if (initial.current?.genres.length && genreAttempt === 0) return;
    let active = true;
    client
      .genres(type)
      .then((items) => {
        if (!active) return;
        const restore =
          (document.activeElement as HTMLElement)?.dataset.focus ===
          "genres-retry";
        setGenres(items);
        setGenreError(false);
        if (restore) focusById("genre-All");
      })
      .catch(() => {
        if (active) setGenreError(true);
      });
    return () => {
      active = false;
    };
  }, [client, type, genreAttempt]);
  return (
    <main className="page scroll-page browse-page">
      <div className="eyebrow">FIND YOUR NEXT FAVORITE</div>
      <div className="browse-heading">
        <h1>{type === "movie" ? "Movies" : "TV Shows"}</h1>
        <span>Explore the full TMDB catalog</span>
      </div>
      <div className="browse-controls">
        <div className="browse-control-row">
          <span className="control-label" id="genre-label">
            Genre
          </span>
          <div
            className="filter-row"
            role="group"
            aria-labelledby="genre-label"
          >
            <Button
              id="genre-All"
              className={genre === undefined ? "selected" : ""}
              aria-pressed={genre === undefined}
              onClick={() => setGenre(undefined)}
            >
              All genres
            </Button>
            {genres.map((g) => (
              <Button
                key={g.id}
                id={`genre-${g.name}`}
                className={genre === g.id ? "selected" : ""}
                aria-pressed={genre === g.id}
                onClick={() => setGenre(g.id)}
              >
                {g.name}
              </Button>
            ))}
          </div>
        </div>
        <div className="browse-control-row">
          <span className="control-label" id="sort-label">
            Sort by
          </span>
          <div className="filter-row" role="group" aria-labelledby="sort-label">
            {sorts.map(([value, label]) => (
              <Button
                key={value}
                id={`sort-${value}`}
                className={sort === value ? "selected" : ""}
                aria-pressed={sort === value}
                onClick={() => setSort(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        {genreError && (
          <div className="inline-error" role="status">
            <span>
              Genre choices couldn’t load. You can still browse all titles.
            </span>
            <Button
              id="genres-retry"
              onClick={() => setGenreAttempt((value) => value + 1)}
            >
              Retry genres
            </Button>
          </div>
        )}
      </div>
      <BrowseResults
        memory={memory}
        key={`${genre ?? "all"}-${sort}`}
        type={type}
        client={client}
        open={open}
        saved={saved}
        genre={genre}
        sort={sort}
      />
    </main>
  );
}

function BrowseResults({
  type,
  client,
  open,
  saved,
  genre,
  sort,
  memory,
}: Props & { genre?: number; sort: DiscoverSort }) {
  const initial = useRef(
    memory.browseResults?.genre === genre && memory.browseResults?.sort === sort
      ? memory.browseResults.data
      : undefined,
  );
  const restorePending = useRef(!!initial.current?.page);
  const [data, setData] = useState<BrowseData>(
    initial.current ?? { items: [], page: 0, more: false },
  );
  const [requestedPage, setRequestedPage] = useState(
    initial.current?.page || 1,
  );
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(!initial.current?.page);
  const [error, setError] = useState("");
  const pendingFocus = useRef<string>();
  const lastData = useRef(data);
  useLayoutEffect(() => {
    lastData.current = data;
    memory.browseResults = { genre, sort, data };
  }, [memory, genre, sort, data]);
  useEffect(() => {
    if (restorePending.current) {
      restorePending.current = false;
      return;
    }
    let active = true;
    setBusy(true);
    const previousItems = lastData.current.items;
    client
      .discover(type, requestedPage, { genre, sort })
      .then((result) => {
        if (!active) return;
        const focused = (document.activeElement as HTMLElement)?.dataset.focus;
        const added = result.items.filter(
          (item) =>
            !previousItems.some((old) => mediaKey(old) === mediaKey(item)),
        );
        const items = [...previousItems, ...added];
        if (focused === "browse-more" || focused === "browse-retry") {
          const target = added[0] || items[items.length - 1];
          pendingFocus.current = target
            ? `browse-${mediaKey(target)}`
            : "genre-All";
        }
        setData({ items, page: requestedPage, more: result.more });
        setError("");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        const focused = (document.activeElement as HTMLElement)?.dataset.focus;
        if (focused === "browse-more" || focused === "browse-retry")
          pendingFocus.current = "browse-retry";
        setError(
          reason instanceof Error
            ? reason.message
            : "Titles couldn’t load. Please try again.",
        );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
    // data is the last successful page; updating it must not re-fetch a page.
  }, [client, type, genre, sort, requestedPage, attempt]);
  useEffect(() => {
    if (!busy && pendingFocus.current) {
      focusById(pendingFocus.current);
      pendingFocus.current = undefined;
    }
  }, [busy]);
  return (
    <section aria-label="Browse results" aria-busy={busy}>
      <div className="browse-summary" role="status">
        {data.items.length
          ? `${data.items.length} ${data.items.length === 1 ? "title" : "titles"}${data.more ? " loaded" : " in this collection"}`
          : busy
            ? "Finding titles…"
            : ""}
      </div>
      <div
        className="catalog-grid"
        onFocus={(event) => {
          if (busy || error || !data.more || requestedPage > data.page) return;
          const grid = event.currentTarget;
          const index = Array.from(grid.children).indexOf(event.target);
          if (index < 0) return;
          const columns = getComputedStyle(grid)
            .gridTemplateColumns.trim()
            .split(/\s+/).length;
          const penultimateRow = Math.max(
            0,
            Math.ceil(data.items.length / columns) - 2,
          );
          if (Math.floor(index / columns) >= penultimateRow)
            setRequestedPage(data.page + 1);
        }}
      >
        {data.items.map((media) => (
          <Card
            key={mediaKey(media)}
            media={media}
            id={`browse-${mediaKey(media)}`}
            open={() => open(media)}
            saved={saved.has(mediaKey(media))}
          />
        ))}
      </div>
      {error && (
        <div className="inline-error" role="alert">
          <span>{error}</span>
          <Button
            id="browse-retry"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) setAttempt((value) => value + 1);
            }}
          >
            {busy ? "Retrying…" : "Try again"}
          </Button>
        </div>
      )}
      {busy && !data.items.length && <Loading />}
      {data.more && !error && (
        <Button
          id="browse-more"
          className="load-more"
          aria-disabled={busy}
          onClick={() => {
            if (!busy) setRequestedPage(data.page + 1);
          }}
        >
          {busy ? "Loading more…" : "More titles"} <ArrowRight size={22} />
        </Button>
      )}
      {!busy && !error && !data.items.length && (
        <Empty title="No titles in this selection">
          Try another genre or sort order.
        </Empty>
      )}
    </section>
  );
}
