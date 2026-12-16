import { useQuery } from "@tanstack/react-query";
import { Button, Card, Shelf } from "../../components/UI";
import type { CatalogClient } from "../../lib/tmdb";
import { isWatched, latestProgress } from "../../lib/progress";
import { mediaKey, type Media, type Progress } from "../../types";
import { collectionQuery } from "./queries";

export function CollectionShelf({
  collection,
  currentId,
  client,
  open,
  saved,
  progress,
}: {
  collection: NonNullable<Media["collection"]>;
  currentId: number;
  client: CatalogClient;
  open: (media: Media) => void;
  saved: Set<string>;
  progress: Progress[];
}) {
  const result = useQuery(collectionQuery(client, collection.id));
  const items = result.data?.items.filter((movie) => movie.id !== currentId);
  if (items?.length === 0) return null;
  if (!result.data) {
    return (
      <section
        className="collection-status"
        aria-labelledby="collection-heading"
      >
        <h2 id="collection-heading">More in this collection</h2>
        <p className="muted">{collection.name}</p>
        {result.isError ? (
          <div className="inline-error" role="status">
            Couldn’t load this collection.
            <Button id="collection-retry" onClick={() => void result.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <p role="status" className="muted">
            Loading collection…
          </p>
        )}
      </section>
    );
  }
  return (
    <Shelf title="More in this collection" subtitle={result.data.name}>
      {items?.map((movie) => {
        const latest = latestProgress(movie, progress);
        return (
          <Card
            key={movie.id}
            id={`collection-movie:${movie.id}`}
            media={movie}
            open={() => open(movie)}
            saved={saved.has(mediaKey(movie))}
            watched={latest ? isWatched(latest) : false}
            client={client}
          />
        );
      })}
    </Shelf>
  );
}
