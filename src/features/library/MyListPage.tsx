import { ArrowRight, BookmarkPlus } from "lucide-react";
import type { Media } from "../../types";
import { mediaKey } from "../../types";
import { Button, Card, Empty } from "../../components/UI";
export function MyListPage({
  saved,
  open,
  browse,
}: {
  saved: Media[];
  open: (media: Media) => void;
  browse: () => void;
}) {
  return (
    <main className="page scroll-page">
      <div className="eyebrow">SAVED FOR A GOOD EVENING</div>
      <h1>
        My List
        <span className="title-count">
          {saved.length} {saved.length === 1 ? "title" : "titles"}
        </span>
      </h1>
      <p className="page-description">Your next great watch, saved.</p>
      {saved.length ? (
        <div className="catalog-grid">
          {saved.map((media) => (
            <Card
              key={mediaKey(media)}
              media={media}
              id={`saved-${mediaKey(media)}`}
              open={() => open(media)}
              saved
            />
          ))}
        </div>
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
