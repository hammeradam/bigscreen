import { CatalogSkeleton } from "../../components/CatalogSkeleton";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { browseQuery, genresQuery } from "./queries";
import { shouldPrefetch } from "./pagination";
import { ArrowRight } from "lucide-react";
import type { ViewMemory } from "../../lib/viewMemory";
import { mediaKey, type Media, type MediaType } from "../../types";
import { CatalogClient, type DiscoverSort } from "../../lib/tmdb";
import { focusById } from "../../lib/remote";
import { Button, Card, Empty } from "../../components/UI";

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
  const genreResult = useQuery(genresQuery(client, type));
  const genres = genreResult.data ?? [];
  const genreError = !!genreResult.error;
  useLayoutEffect(() => {
    memory.browse = { genre, sort };
  }, [memory, genre, sort]);
  const retryGenres = async () => {
    const result = await genreResult.refetch();
    if (!result.error) focusById("genre-All");
  };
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
            <Button id="genres-retry" onClick={() => void retryGenres()}>
              Retry genres
            </Button>
          </div>
        )}
      </div>
      <BrowseResults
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
}: Omit<Props, "memory"> & { genre?: number; sort: DiscoverSort }) {
  const queryClient = useQueryClient();
  const options = browseQuery(client, type, { genre, sort });
  const result = useInfiniteQuery(options);
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (result.data?.pages.flatMap((page) => page.items) ?? []).filter(
      (item) => {
        const key = mediaKey(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      },
    );
  }, [result.data]);
  const busy = result.isFetching;
  const error = result.error?.message ?? "";
  const data = {
    items,
    page: result.data?.pages.length ?? 0,
    more: !!result.hasNextPage,
  };
  const pendingFocus = useRef<number>();
  const firstAppended = useRef<number>();
  // Focus can move onto More titles while an automatic page request is in
  // flight. Track where focus went so the completion effect knows whether the
  // button was the last known focus target.
  const focusDuringLoad = useRef<string>();
  useEffect(() => {
    if (!busy) return;
    const track = (event: FocusEvent) => {
      focusDuringLoad.current = (event.target as HTMLElement | null)?.dataset
        ?.focus;
    };
    document.addEventListener("focusin", track);
    return () => document.removeEventListener("focusin", track);
  }, [busy]);
  const more = () => {
    if (
      !result.hasNextPage ||
      result.isFetching ||
      queryClient.getQueryState(options.queryKey)?.fetchStatus === "fetching"
    )
      return;
    const focus = (document.activeElement as HTMLElement)?.dataset.focus;
    firstAppended.current = items.length;
    if (focus === "browse-more" || focus === "browse-retry")
      pendingFocus.current = items.length;
    void result.fetchNextPage();
  };
  const retry = () => {
    if (busy) return;
    if (
      (document.activeElement as HTMLElement)?.dataset.focus === "browse-retry"
    )
      pendingFocus.current = items.length;
    if (result.data) void result.fetchNextPage();
    else void result.refetch();
  };
  useEffect(() => {
    if (busy) return;
    const moreFocused = focusDuringLoad.current === "browse-more";
    focusDuringLoad.current = undefined;
    if (pendingFocus.current === undefined && !moreFocused) return;
    // A page request started from the grid can complete after focus has moved
    // onto More titles. Appending puts that button below the new rows, so
    // continue from the first appended title instead of stranding focus
    // off-screen with nowhere to go.
    const index = pendingFocus.current ?? firstAppended.current;
    const target = items[index ?? -1] ?? items[items.length - 1];
    pendingFocus.current = undefined;
    focusById(
      error
        ? "browse-retry"
        : target
          ? `browse-${mediaKey(target)}`
          : "genre-All",
    );
  }, [busy, error, items]);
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
          if (busy || error || !data.more) return;
          const grid = event.currentTarget;
          const index = Array.from(grid.children).indexOf(event.target);
          if (index < 0) return;
          const columns = getComputedStyle(grid)
            .gridTemplateColumns.trim()
            .split(/\s+/).length;
          if (shouldPrefetch(index, data.items.length, columns)) more();
        }}
      >
        {data.items.map((media) => (
          <Card
            key={mediaKey(media)}
            media={media}
            id={`browse-${mediaKey(media)}`}
            open={() => open(media)}
            saved={saved.has(mediaKey(media))}
            client={client}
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
              retry();
            }}
          >
            {busy ? "Retrying…" : "Try again"}
          </Button>
        </div>
      )}
      {busy && !data.items.length && (
        <CatalogSkeleton label="Loading titles…" />
      )}
      {data.more && !error && (
        <Button
          id="browse-more"
          className="load-more"
          aria-disabled={busy}
          onClick={() => {
            more();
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
