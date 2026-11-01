import { ArrowRight, BookmarkPlus, Check } from "lucide-react";
import type { Episode, Media, Progress } from "../../types";
import { mediaKey } from "../../types";
import { image } from "../../lib/tmdb";
import { Brand } from "../../components/Brand";
import {
  Button,
  Card,
  Empty,
  Loading,
  PlayIcon,
  Shelf,
} from "../../components/UI";
import { ContinueWatching } from "../library/ContinueWatching";
export type HomeShelf = { movies: Media[]; tv: Media[] };
export function HomePage({
  loading,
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
  loading: boolean;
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
  return (
    <main className="home-page scroll-page">
      {loading ? (
        <Loading />
      ) : error ? (
        <Empty
          title="The catalog couldn’t load"
          action={
            <div className="actions">
              <Button id="catalog-retry" onClick={retry}>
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
                <span>{hero.year}</span>
                <span>
                  {hero.genres.slice(0, 2).join(" · ") || "Featured film"}
                </span>
                {hero.runtime && (
                  <span>
                    {Math.floor(hero.runtime / 60)}h {hero.runtime % 60}m
                  </span>
                )}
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
                  <PlayIcon />
                  Explore film
                </Button>
                <Button id="hero-save" onClick={() => toggleSaved(hero)}>
                  {saved.has(mediaKey(hero)) ? <Check /> : <BookmarkPlus />}
                  {saved.has(mediaKey(hero)) ? "In My List" : "My List"}
                </Button>
              </div>
            </div>
          </section>
          <div className="home-shelves">
            <ContinueWatching
              items={inProgress}
              resume={(entry) => resume(entry.media, entry.episode)}
              removeProgress={removeProgress}
              watchProgress={watchProgress}
              undoRemove={undoRemove}
            />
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
        <Empty title="No titles available">Please try again later.</Empty>
      )}
    </main>
  );
}
