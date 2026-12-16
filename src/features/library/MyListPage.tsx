import { useLayoutEffect, useState } from "react";
import { ArrowRight, BookmarkPlus } from "lucide-react";
import type { ViewMemory } from "../../lib/viewMemory";
import { focusById } from "../../lib/remote";
import type { CatalogClient } from "../../lib/tmdb";
import type { MediaType, Media } from "../../types";
import { mediaKey } from "../../types";
import { Button, Card, Empty } from "../../components/UI";
const filters = [
  ["all", "All titles"],
  ["movie", "Movies"],
  ["tv", "TV Shows"],
] as const;
export function MyListPage({
  client,
  saved,
  open,
  browse,
  memory,
}: {
  client: CatalogClient;
  saved: Media[];
  open: (media: Media) => void;
  browse: () => void;
  memory: ViewMemory;
}) {
  const [type, setType] = useState<MediaType | "all">(
    memory.list?.type ?? "all",
  );
  useLayoutEffect(() => {
    memory.list = { type };
  }, [memory, type]);
  const visible =
    type === "all" ? saved : saved.filter((media) => media.type === type);
  return (
    <main className="page scroll-page">
      <div className="eyebrow">SAVED FOR A GOOD EVENING</div>
      <h1>
        My List
        <span className="title-count" aria-live="polite" aria-atomic="true">
          {visible.length !== saved.length && `${visible.length} of `}
          {saved.length} {saved.length === 1 ? "title" : "titles"}
        </span>
      </h1>
      <p className="page-description">Your next great watch, saved.</p>
      {saved.length > 0 && (
        <div
          className="filter-row"
          role="group"
          aria-label="Filter saved titles"
        >
          {filters.map(([value, label]) => (
            <Button
              key={value}
              id={`list-filter-${value}`}
              className={type === value ? "selected" : ""}
              aria-pressed={type === value}
              onClick={() => setType(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {visible.length ? (
        <div className="catalog-grid">
          {visible.map((media) => (
            <Card
              key={mediaKey(media)}
              media={media}
              id={`saved-${mediaKey(media)}`}
              open={() => open(media)}
              saved
              client={client}
            />
          ))}
        </div>
      ) : saved.length ? (
        <Empty
          title={type === "movie" ? "No saved movies" : "No saved TV shows"}
          icon={<BookmarkPlus size={48} />}
          action={
            <Button
              id="list-filter-reset"
              onClick={() => {
                setType("all");
                focusById("list-filter-all");
              }}
            >
              Show all titles
            </Button>
          }
        >
          Your other saved titles are still in My List. Choose All titles to see
          them.
        </Empty>
      ) : (
        <Empty
          title="Make room for your favorites"
          icon={<BookmarkPlus size={48} />}
          action={
            <Button id="empty-browse" className="primary" onClick={browse}>
              <span>Explore movies</span>{" "}
              <ArrowRight size={22} aria-hidden="true" />
            </Button>
          }
        >
          Add a title to My List from its details screen. It will be waiting
          here when you’re ready.
        </Empty>
      )}
    </main>
  );
}
