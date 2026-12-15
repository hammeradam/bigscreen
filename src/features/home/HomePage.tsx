import { useQuery } from "@tanstack/react-query";
import { FollowedShows } from "../shows/FollowedShows";
import type { CatalogClient } from "../../lib/tmdb";
import { ShowReminders } from "../shows/ShowReminders";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, BookmarkPlus, Check, Info, Star } from "lucide-react";
import type { Episode, Media, Progress } from "../../types";
import { mediaKey } from "../../types";
import { image } from "../../lib/tmdb";
import { focusById } from "../../lib/remote";
import { formatRuntime } from "../../lib/media";
import { Brand } from "../../components/Brand";
import { Button, Card, Empty, Loading, Shelf } from "../../components/UI";
import { ContinueWatching } from "../library/ContinueWatching";

function SpotlightTitle({
  client,
  media,
}: {
  client: CatalogClient;
  media: Media;
}) {
  const { type, id, title } = media;
  const { data } = useQuery({
    queryKey: ["spotlight-logo", client.scope, client.language, type, id],
    queryFn: ({ signal }) => client.titleLogo(type, id, signal),
    enabled: client.live && !media.logo,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const src = image(media.logo || data);
  const [loaded, setLoaded] = useState<string>();
  const ready = src && loaded === src;
  return (
    <h1 aria-label={title}>
      {!ready && title}
      {src && (
        <img
          key={src}
          className="spotlight-logo"
          src={src}
          alt=""
          hidden={!ready}
          onLoad={() => setLoaded(src)}
          onError={() => setLoaded(undefined)}
        />
      )}
    </h1>
  );
}

function SpotlightArt({ media }: { media: Media }) {
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const backdrop = !backdropFailed && image(media.backdrop, "w1280");
  const poster = !posterFailed && image(media.poster, "w500");
  return (
    <div className="hero-background" aria-hidden="true">
      {backdrop ? (
        <img
          className="hero-backdrop"
          src={backdrop}
          alt=""
          onError={() => setBackdropFailed(true)}
        />
      ) : poster ? (
        <img
          className="hero-poster"
          src={poster}
          alt=""
          onError={() => setPosterFailed(true)}
        />
      ) : null}
    </div>
  );
}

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
  const inList = hero && saved.has(mediaKey(hero));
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
            <SpotlightArt
              key={`${hero.backdrop}:${hero.poster}`}
              media={hero}
            />
            <div className="hero-shade" />
            <div className="hero-content">
              <div className="eyebrow featured-label">TONIGHT’S SPOTLIGHT</div>
              <SpotlightTitle client={client} media={hero} />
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
                {hero.year && <span>{hero.year}</span>}
                <span>
                  {hero.genres.slice(0, 2).join(" · ") ||
                    (hero.type === "tv" ? "Featured series" : "Featured film")}
                </span>
                {hero.runtime && <span>{formatRuntime(hero.runtime)}</span>}
              </div>
              {hero.overview && <p>{hero.overview}</p>}
              <div
                className="actions"
                onFocus={(event) => {
                  // Keep the pressed button under the pointer until click.
                  if (event.target.matches(":active")) return;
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
                  {inList ? (
                    <Check aria-hidden="true" />
                  ) : (
                    <BookmarkPlus aria-hidden="true" />
                  )}
                  {inList ? "Remove from My List" : "Add to My List"}
                </Button>
              </div>
            </div>
          </section>
          <div className="home-shelves">
            <FollowedShows client={client} open={open} />
            <ContinueWatching
              client={client}
              items={inProgress}
              resume={(entry) => resume(entry.media, entry.episode)}
              removeProgress={removeProgress}
              watchProgress={watchProgress}
              undoRemove={undoRemove}
            />
            {home.movies.length > 0 && (
              <Shelf
                title="Trending this week"
                subtitle={`${home.movies.length} ${home.movies.length === 1 ? "film" : "films"}`}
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
              <Shelf
                title="One more episode"
                subtitle={`${home.tv.length} series`}
              >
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
