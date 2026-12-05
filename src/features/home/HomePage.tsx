import { FollowedShows } from "../shows/FollowedShows";
import type { CatalogClient } from "../../lib/tmdb";
import { ShowReminders } from "../shows/ShowReminders";
import { useLayoutEffect, useRef } from "react";
import { ArrowRight, BookmarkPlus, Check, Info, Star } from "lucide-react";
import type { Episode, Media, Progress } from "../../types";
import { mediaKey } from "../../types";
import { image } from "../../lib/tmdb";
import { focusById } from "../../lib/remote";
import { formatRuntime } from "../../lib/media";
import { Brand } from "../../components/Brand";
import { Button, Card, Empty, Loading, Shelf } from "../../components/UI";
import { ContinueWatching } from "../library/ContinueWatching";
export type HomeShelf = { movies: Media[]; tv: Media[] };
export function HomePage({
  client,
  loading,
  refreshing,
  error,
  hero,
  home,
  saved,
  inProgress,
  open,
  toggleSaved,
  browse,
  retry,
  settings,
  resume,
  removeProgress,
  watchProgress,
  undoRemove,
}: {
  client: CatalogClient;
  loading: boolean;
  refreshing: boolean;
  error: string;
  hero?: Media;
  home: HomeShelf;
  saved: Set<string>;
  inProgress: Progress[];
  open: (media: Media) => void;
  toggleSaved: (media: Media) => void;
  browse: () => void;
  retry: () => void;
  settings: () => void;
  resume: (media: Media, episode?: Episode) => void;
  removeProgress: (key: string) => Promise<void>;
  watchProgress: (entry: Progress) => Promise<void>;
  undoRemove: () => Promise<void>;
}) {
  const returnToSpotlight = useRef(false);
  useLayoutEffect(() => {
    if (!hero || !returnToSpotlight.current) return;
    returnToSpotlight.current = false;
    if (document.activeElement === document.body) focusById("hero-details");
  }, [hero]);
  const retryCatalog = () => {
    if (refreshing) return;
    returnToSpotlight.current = true;
    retry();
  };
  return (
    <main className="home-page scroll-page">
      <ShowReminders open={open} />
      {loading ? (
        <Loading />
      ) : error ? (
        <Empty
          title="The catalog couldn’t load"
          tone="error"
          action={
            <div className="actions">
              <Button
                id="catalog-retry"
                className="primary"
                aria-disabled={refreshing}
                onClick={retryCatalog}
              >
                Try again
              </Button>
              <Button id="catalog-settings" onClick={settings}>
                Connection settings
              </Button>
            </div>
          }
        >
          {error}
        </Empty>
      ) : hero ? (
        <>
          <section className="hero">
            <div
              className="hero-background"
              style={{
                backgroundImage: `url('${image(hero.backdrop, "w1280") || image(hero.poster, "w780") || ""}')`,
              }}
            />
            <div className="hero-shade" />
            <div className="hero-content">
              <div className="eyebrow featured-label">TONIGHT’S SPOTLIGHT</div>
              <h1>{hero.title}</h1>
              <div className="metadata">
                {!!hero.rating && (
                  <span
                    className="hero-rating"
                    role="img"
                    aria-label={`${hero.rating.toFixed(1)} out of 10 on TMDB`}
                  >
                    <Star size={20} fill="currentColor" aria-hidden="true" />
                    {hero.rating.toFixed(1)}
                  </span>
                )}
                <span>{hero.year}</span>
                <span>
                  {hero.genres.slice(0, 2).join(" · ") ||
                    (hero.type === "tv" ? "Featured series" : "Featured film")}
                </span>
                {hero.runtime && <span>{formatRuntime(hero.runtime)}</span>}
              </div>
              <p>{hero.overview}</p>
              <div
                className="actions"
                onFocus={(event) => {
                  const viewport =
                    event.currentTarget.closest<HTMLElement>(".scroll-page");
                  if (viewport) viewport.scrollTop = 0;
                }}
              >
                <Button
                  id="hero-details"
                  className="primary"
                  onClick={() => open(hero)}
                >
                  <Info aria-hidden="true" />
                  {hero.type === "tv" ? "Explore series" : "Explore film"}
                </Button>
                <Button id="hero-save" onClick={() => toggleSaved(hero)}>
                  {saved.has(mediaKey(hero)) ? <Check /> : <BookmarkPlus />}
                  {saved.has(mediaKey(hero)) ? "In My List" : "My List"}
                </Button>
              </div>
            </div>
          </section>
          <div className="home-shelves">
            <FollowedShows client={client} open={open} />
            <ContinueWatching
              items={inProgress}
              resume={(entry) => resume(entry.media, entry.episode)}
              removeProgress={removeProgress}
              watchProgress={watchProgress}
              undoRemove={undoRemove}
            />
            {home.movies.length > 0 && (
              <Shelf
                title="Trending this week"
                subtitle="Find your next great watch"
              >
                {home.movies.map((media) => (
                  <Card
                    key={mediaKey(media)}
                    media={media}
                    id={`home-${mediaKey(media)}`}
                    open={() => open(media)}
                    saved={saved.has(mediaKey(media))}
                  />
                ))}
              </Shelf>
            )}
            {home.tv.length > 0 && (
              <Shelf title="One more episode">
                {home.tv.map((media) => (
                  <Card
                    key={mediaKey(media)}
                    media={media}
                    id={`home-${mediaKey(media)}`}
                    open={() => open(media)}
                    saved={saved.has(mediaKey(media))}
                  />
                ))}
              </Shelf>
            )}
            <div className="collection-footer">
              <Brand />
              <span>A little less scrolling. A little more cinema.</span>
              <Button id="home-browse" className="text-button" onClick={browse}>
                Explore the collection <ArrowRight size={20} />
              </Button>
            </div>
          </div>
        </>
      ) : (
        <Empty
          title="No titles available"
          action={
            <div className="actions" aria-busy={refreshing}>
              <Button
                id="home-empty-refresh"
                className="primary"
                aria-label="Refresh catalog"
                aria-disabled={refreshing}
                onClick={retryCatalog}
              >
                {refreshing ? "Refreshing…" : "Refresh catalog"}
              </Button>
              <Button id="home-empty-settings" onClick={settings}>
                Connection settings
              </Button>
            </div>
          }
        >
          Refresh the catalog, or check your connection in Settings.
        </Empty>
      )}
    </main>
  );
}
