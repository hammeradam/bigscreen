import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search as SearchIcon,
  Settings2,
  ArrowRight,
  BookmarkPlus,
  Check,
  CircleHelp,
} from "lucide-react";
import {
  defaults,
  mediaKey,
  playbackKey,
  type Media,
  type Episode,
  type Preferences,
  type Progress,
  type Source,
} from "./types";
import { storage } from "./lib/storage";
import { validateMediaUrl } from "./lib/media";
import { CatalogClient, image } from "./lib/tmdb";
import { focusById, moveFocus, registerRemote } from "./lib/remote";
import {
  Button,
  Card,
  Empty,
  Loading,
  Modal,
  PlayIcon,
  Shelf,
} from "./components/UI";
import { Details } from "./components/Details";
import { Search } from "./components/Search";
import { Settings } from "./components/Settings";
import { Player, SourceDialog } from "./components/Player";
import { EmbeddedPlayer } from "./components/EmbeddedPlayer";
import { ExternalPlayer } from "./components/ExternalPlayer";
import { vidsrcUrl } from "./lib/providers";
type Route =
  | {
      page: "home" | "movies" | "tv" | "list" | "search" | "settings";
      focus?: string;
    }
  | { page: "details"; media: Media; focus?: string };
type Playback = {
  provider: "native" | "cinezo";
  media: Media;
  episode?: Episode;
  source: Source;
  restart: boolean;
};
const initialFocus = (route: Route) =>
  route.focus ||
  (route.page === "details"
    ? "details-play"
    : route.page === "search"
      ? "key-A"
      : route.page === "settings"
        ? "settings-token"
        : route.page === "home"
          ? "hero-details"
          : `nav-${route.page}`);
export default function App() {
  const [preferences, setPreferences] = useState(defaults);
  const [saved, setSaved] = useState<Media[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState<Route[]>([{ page: "home" }]);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [exit, setExit] = useState(false);
  const [sourceDialog, setSourceDialog] = useState<{
    media: Media;
    episode?: Episode;
    existing?: Source;
  }>();
  const [playback, setPlayback] = useState<Playback>();
  const [embedded, setEmbedded] = useState<{
    media: Media;
    episode?: Episode;
  }>();
  const [nextPlayback, setNextPlayback] = useState<Playback>();
  const [home, setHome] = useState<{ movies: Media[]; tv: Media[] }>({
    movies: [],
    tv: [],
  });
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [retry, setRetry] = useState(0);
  const route = history[history.length - 1];
  const client = useMemo(
    () => new CatalogClient(preferences),
    [preferences.token, preferences.language],
  );
  useEffect(() => {
    let active = true;
    setNextPlayback(undefined);
    if (!playback?.episode || playback.provider !== "native") return;
    const current = playback;
    void (async () => {
      const episode = current.episode!;
      const episodes = await client.episodes(current.media, episode.season);
      let next = episodes.find((e) => e.number === episode.number + 1);
      if (!next) {
        const nextSeason = current.media.seasons?.find(
          (s) => s.number === episode.season + 1,
        );
        if (nextSeason)
          next = (await client.episodes(current.media, nextSeason.number))[0];
      }
      if (
        !next ||
        (next.airDate && new Date(next.airDate).getTime() > Date.now())
      )
        return;
      const source = await storage.source(playbackKey(current.media, next));
      if (source && active)
        setNextPlayback({
          provider: "native",
          media: current.media,
          episode: next,
          source,
          restart: false,
        });
    })().catch(() => {
      /* A missing next episode never interrupts current playback. */
    });
    return () => {
      active = false;
    };
  }, [playback, client]);
  const savedKeys = useMemo(() => new Set(saved.map(mediaKey)), [saved]);
  const report = useCallback((message: string) => setError(message), []);
  useEffect(() => {
    registerRemote();
    Promise.all([storage.preferences(), storage.saved(), storage.progress()])
      .then(([prefs, titles, watched]) => {
        setPreferences(prefs);
        setSaved(titles);
        setProgress(watched);
      })
      .catch(() =>
        report(
          "Local storage is unavailable. Settings and progress cannot be saved. Enable IndexedDB and reload.",
        ),
      )
      .finally(() => setReady(true));
  }, [report]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    setLoading(true);
    setCatalogError("");
    client
      .home()
      .then((items) => {
        if (active) setHome(items);
      })
      .catch((e) => {
        if (active) {
          setHome({ movies: [], tv: [] });
          setCatalogError(e.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, ready, retry]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useEffect(() => {
    if (!ready || sourceDialog || exit) return;
    const timer = setTimeout(() => {
      if (embedded) focusById("embed-enter");
      else if (playback)
        focusById(playback.provider === "cinezo" ? "external-enter" : "player-toggle");
      else {
        const viewport = document.querySelector<HTMLElement>(".scroll-page");
        if (viewport && !route.focus) viewport.scrollTop = 0;
        focusById(initialFocus(route));
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [route, ready, playback, embedded, sourceDialog, exit]);
  const remember = () => (document.activeElement as HTMLElement)?.dataset.focus;
  const navigate = (next: Route) => {
    const current = { ...route, focus: remember() };
    setHistory([...history.slice(0, -1), current, next]);
  };
  const tab = (page: Route["page"]) => {
    if (page === "details") return;
    setHistory([{ page }]);
  };
  const back = () => {
    if (sourceDialog) {
      setSourceDialog(undefined);
      return;
    }
    if (exit) {
      setExit(false);
      return;
    }
    if (embedded) {
      setEmbedded(undefined);
      return;
    }
    if (playback) {
      setPlayback(undefined);
      return;
    }
    if (
      route.page === "search" &&
      document.querySelector('[data-keyboard-open="true"]')
    ) {
      window.dispatchEvent(new Event("close-keyboard"));
      return;
    }
    if (history.length > 1) {
      setHistory(history.slice(0, -1));
      return;
    }
    if (route.page !== "home") {
      setHistory([{ page: "home" }]);
      return;
    }
    setExit(true);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const code = e.keyCode;
      const backKey =
        e.key === "Escape" || code === 10009 || code === 461 || code === 413;
      if (backKey) {
        e.preventDefault();
        if (!e.repeat) back();
        return;
      }
      const input = document.activeElement instanceof HTMLInputElement;
      const directions: Record<number, "left" | "right" | "up" | "down"> = {
        37: "left",
        38: "up",
        39: "right",
        40: "down",
      };
      if (directions[code]) {
        if (input && (code === 37 || code === 39)) return;
        e.preventDefault();
        moveFocus(directions[code]);
        return;
      }
      if (code === 13 && !input) {
        e.preventDefault();
        if (!e.repeat) (document.activeElement as HTMLElement)?.click();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const open = (media: Media) => navigate({ page: "details", media });
  const toggleSaved = async (media: Media) => {
    try {
      if (savedKeys.has(mediaKey(media))) {
        await storage.unsave(media);
        setSaved((items) =>
          items.filter((m) => mediaKey(m) !== mediaKey(media)),
        );
        setToast("Removed from My List");
      } else {
        await storage.save(media);
        setSaved((items) => [...items, media]);
        setToast("Added to My List");
      }
    } catch {
      report("Your list could not be saved. Please try again.");
    }
  };
  const configureNative = async (media: Media, episode?: Episode) => {
    try {
      const existing = await storage.source(playbackKey(media, episode));
      setSourceDialog({ media, episode, existing });
    } catch {
      report("Playback settings could not be read from this device.");
    }
  };
  const resumeNative = async (media: Media, episode?: Episode) => {
    try {
      const source = await storage.source(playbackKey(media, episode));
      if (source) {
        try {
          validateMediaUrl(source.url);
          if (source.subtitleUrl) validateMediaUrl(source.subtitleUrl);
        } catch {
          setSourceDialog({ media, episode, existing: source });
          return;
        }
        setPlayback({ provider: "native", media, episode, source, restart: false });
      } else {
        setSourceDialog({ media, episode });
      }
    } catch {
      report("Playback settings could not be read from this device.");
    }
  };
  const play = async (media: Media, episode?: Episode) => {
    if (preferences.playbackProvider === "vidsrc") {
      try {
        vidsrcUrl(media, episode);
        setEmbedded({ media, episode });
      } catch (error) {
        report(
          error instanceof Error
            ? error.message
            : "The external player could not be opened.",
        );
      }
      return;
    } else if (preferences.playbackProvider === "cinezo") {
      // For Cinezo player, go directly to the external player
      setPlayback({ 
        provider: "cinezo",
        media, 
        episode, 
        source: { key: playbackKey(media, episode), url: "" }, // Empty URL as it's handled by Cinezo
        restart: false 
      });
      return;
    } else {
      await resumeNative(media, episode);
    }
  };
  const savePreferences = async (next: Preferences) => {
    try {
      await storage.setPreferences(next);
      setPreferences(next);
      return true;
    } catch {
      report(
        "Preferences could not be saved. Your previous settings are unchanged.",
      );
      return false;
    }
  };
  const updateProgress = useCallback(
    (value: Progress) =>
      setProgress((items) => [
        ...items.filter((p) => p.key !== value.key),
        value,
      ]),
    [],
  );
  const inProgress = progress
    .filter((p) => p.seconds > 0 && p.duration - p.seconds > 15)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const hero = home.movies.find((m) => m.id === 693134) || home.movies[0];
  if (!ready)
    return (
      <div className="boot">
        <Brand />
        <Loading />
      </div>
    );
  return (
    <div
      className={`app ${preferences.largeText ? "large-text" : ""} ${preferences.reducedMotion ? "reduce-motion" : ""}`}
    >
      {!playback && !embedded && (
        <header className="topbar">
          <button
            className="brand-button"
            data-focus="brand-home"
            onClick={() => tab("home")}
            aria-label="CineSphere home"
          >
            <Brand />
          </button>
          <nav aria-label="Main navigation">
            {(
              [
                ["home", "Home"],
                ["movies", "Movies"],
                ["tv", "TV Shows"],
                ["list", "My List"],
              ] as const
            ).map(([page, label]) => (
              <Button
                key={page}
                id={`nav-${page}`}
                className={route.page === page ? "nav-active" : ""}
                onClick={() => tab(page)}
                aria-current={route.page === page ? "page" : undefined}
              >
                {label}
              </Button>
            ))}
          </nav>
          <div className="header-tools">
            <span className="catalog-status">
              <i />
              {client.live ? "TMDB" : "PREVIEW"}
            </span>
            <Button
              id="nav-search"
              className={`icon-button ${route.page === "search" ? "nav-active" : ""}`}
              onClick={() => tab("search")}
              aria-label="Search"
            >
              <SearchIcon />
            </Button>
            <Button
              id="nav-settings"
              className={`icon-button ${route.page === "settings" ? "nav-active" : ""}`}
              onClick={() => tab("settings")}
              aria-label="Settings"
            >
              <Settings2 />
            </Button>
            <span className="avatar" aria-label="Local profile">
              A
            </span>
          </div>
        </header>
      )}
      {embedded ? (
        <EmbeddedPlayer
          key={playbackKey(embedded.media, embedded.episode)}
          {...embedded}
          back={back}
          native={() => {
            const current = embedded;
            setEmbedded(undefined);
            void configureNative(current.media, current.episode);
          }}
        />
      ) : playback ? (
        // Honor the player chosen for this playback session.
        playback.provider === "cinezo" ? (
          <ExternalPlayer
            key={`${playback.source.key}-${playback.source.url}`}
            media={playback.media}
            episode={playback.episode}
            back={back}
            native={() => {
              const current = playback;
              setPlayback(undefined);
              void configureNative(current.media, current.episode);
            }}
          />
        ) : (
          <Player
            key={`${playback.source.key}-${playback.source.url}`}
            {...playback}
            preferences={preferences}
            initialProgress={progress.find((p) => p.key === playback.source.key)}
            next={nextPlayback?.episode}
            onNext={() => {
              if (nextPlayback) setPlayback(nextPlayback);
            }}
            back={back}
            edit={() => {
              const current = playback;
              setPlayback(undefined);
              setSourceDialog({
                media: current.media,
                episode: current.episode,
                existing: current.source,
              });
            }}
            report={report}
            onProgress={updateProgress}
          />
        )
      ) : route.page === "home" ? (
        <main className="home-page scroll-page">
          {loading ? (
            <Loading />
          ) : catalogError ? (
            <Empty
              title="The catalog couldn’t load"
              action={
                <div className="actions">
                  <Button
                    id="catalog-retry"
                    onClick={() => setRetry(retry + 1)}
                  >
                    Try again
                  </Button>
                  <Button id="catalog-settings" onClick={() => tab("settings")}>
                    Connection settings
                  </Button>
                </div>
              }
            >
              {catalogError}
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
                        event.currentTarget.closest<HTMLElement>(
                          ".scroll-page",
                        );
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
                      {savedKeys.has(mediaKey(hero)) ? (
                        <Check />
                      ) : (
                        <BookmarkPlus />
                      )}
                      {savedKeys.has(mediaKey(hero)) ? "In My List" : "My List"}
                    </Button>
                  </div>
                </div>
              </section>
              <div className="home-shelves">
                {!!inProgress.length && (
                  <Shelf
                    title="Pick up where you left off"
                  >
                    <>
                      {inProgress.map((p) => (
                        <Card
                          key={p.key}
                          media={p.media}
                          id={`continue-${p.key}`}
                          wide
                          progress={p}
                          open={() => resumeNative(p.media, p.episode)}
                        />
                      ))}
                    </>
                  </Shelf>
                )}
                <Shelf
                  title={
                    client.live ? "Trending this week" : "The movie collection"
                  }
                >
                  {home.movies.map((m) => (
                    <Card
                      key={mediaKey(m)}
                      media={m}
                      id={`home-${mediaKey(m)}`}
                      open={() => open(m)}
                      saved={savedKeys.has(mediaKey(m))}
                    />
                  ))}
                </Shelf>
                <Shelf
                  title="One more episode"
                >
                  {home.tv.map((m) => (
                    <Card
                      key={mediaKey(m)}
                      media={m}
                      id={`home-${mediaKey(m)}`}
                      open={() => open(m)}
                      saved={savedKeys.has(mediaKey(m))}
                    />
                  ))}
                </Shelf>
                <div className="collection-footer">
                  <Brand />
                  <span>A little less scrolling. A little more cinema.</span>
                  <Button
                    id="home-browse"
                    className="text-button"
                    onClick={() => tab("movies")}
                  >
                    Explore the collection <ArrowRight size={20} />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <Empty title="No titles available">Please try again later.</Empty>
          )}
        </main>
      ) : route.page === "details" ? (
        <Details
          external={preferences.playbackProvider !== "native"}
          key={mediaKey(route.media)}
          media={route.media}
          client={client}
          back={back}
          open={open}
          play={play}
          options={configureNative}
          saved={savedKeys}
          toggle={toggleSaved}
          progress={progress}
        />
      ) : route.page === "search" ? (
        <Search client={client} open={open} saved={savedKeys} />
      ) : route.page === "settings" ? (
        <Settings preferences={preferences} save={savePreferences} />
      ) : route.page === "list" ? (
        <main className="page scroll-page">
          <div className="eyebrow">SAVED FOR A GOOD EVENING</div>
          <h1>
            My List<span className="title-count">{saved.length}</span>
          </h1>
          <p className="page-description">Your next great watch, saved.</p>
          {saved.length ? (
            <div className="catalog-grid">
              {saved.map((m) => (
                <Card
                  key={mediaKey(m)}
                  media={m}
                  id={`saved-${mediaKey(m)}`}
                  open={() => open(m)}
                  saved
                />
              ))}
            </div>
          ) : (
            <Empty
              title="Make room for your favorites"
              action={
                <Button
                  id="empty-browse"
                  className="primary"
                  onClick={() => tab("movies")}
                >
                  Explore movies <ArrowRight size={22} />
                </Button>
              }
            >
              Add a title to My List from its details screen. It will be waiting
              here when you’re ready.
            </Empty>
          )}
        </main>
      ) : (
        <Browse
          type={route.page === "tv" ? "tv" : "movie"}
          client={client}
          open={open}
          saved={savedKeys}
        />
      )}

      {sourceDialog && (
        <SourceDialog
          {...sourceDialog}
          onClose={() => setSourceDialog(undefined)}
          report={report}
          start={(source, restart) => {
            const { media, episode } = sourceDialog;
            setSourceDialog(undefined);
            setPlayback({ provider: "native", media, episode, source, restart });
          }}
        />
      )}
      {exit && (
        <Modal
          label="Leave CineSphere"
          initial="exit-stay"
          onClose={() => setExit(false)}
        >
          <h2>Stay for another story?</h2>
          <p>
            {window.tizen
              ? "You can leave CineSphere and return to your TV."
              : "You’re in the browser preview. Close this tab whenever you’re ready."}
          </p>
          <div className="actions">
            <Button
              id="exit-stay"
              className="primary"
              onClick={() => setExit(false)}
            >
              Keep browsing
            </Button>
            {window.tizen && (
              <Button
                id="exit-confirm"
                onClick={() => {
                  try {
                    window.tizen?.application?.getCurrentApplication().exit();
                  } catch {
                    report(
                      "The TV could not close the app. Use your remote’s Home button.",
                    );
                    setExit(false);
                  }
                }}
              >
                Exit app
              </Button>
            )}
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={22} />
          {toast}
        </div>
      )}
      {error && (
        <div className="error-banner" role="alert">
          <CircleHelp size={22} />
          <span>{error}</span>
          <Button id="dismiss-error" onClick={() => setError("")}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}
function Brand() {
  return (
    <span className="brand">
      {/* <span className="brand-mark">
        <i />
      </span> */}
      <img src="/logo.png" alt="CineSphere" />
      {/* CineSphere */}
    </span>
  );
}
function Browse({
  type,
  client,
  open,
  saved,
}: {
  type: "movie" | "tv";
  client: CatalogClient;
  open: (m: Media) => void;
  saved: Set<string>;
}) {
  const [items, setItems] = useState<Media[]>([]),
    [page, setPage] = useState(1),
    [busy, setBusy] = useState(true),
    [more, setMore] = useState(false),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [genre, setGenre] = useState("All");
  useEffect(() => {
    setPage(1);
    setGenre("All");
    setItems([]);
  }, [type, client]);
  useEffect(() => {
    let active = true;
    setBusy(true);
    client
      .discover(type, page)
      .then((data) => {
        if (active) {
          setItems((old) =>
            page === 1
              ? data.items
              : [
                  ...old,
                  ...data.items.filter(
                    (item) => !old.some((m) => mediaKey(m) === mediaKey(item)),
                  ),
                ],
          );
          setMore(data.more);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [client, type, page, attempt]);
  const genres = [
    "All",
    ...Array.from(new Set(items.flatMap((m) => m.genres))).slice(0, 6),
  ];
  const filtered = items.filter(
    (m) => genre === "All" || m.genres.includes(genre),
  );
  return (
    <main className="page scroll-page">
      <div className="eyebrow">FIND YOUR NEXT FAVORITE</div>
      <div className="browse-heading">
        <h1>{type === "movie" ? "Movies" : "TV Shows"}</h1>
        <span>
          {client.live ? "Popular on TMDB" : "The starter collection"}
        </span>
      </div>
      <div className="filter-row">
        {genres.map((g) => (
          <Button
            key={g}
            id={`genre-${g}`}
            className={genre === g ? "selected" : ""}
            onClick={() => setGenre(g)}
          >
            {g}
          </Button>
        ))}
      </div>
      {error && (
        <div className="inline-error">
          {error}
          <Button id="browse-retry" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </Button>
        </div>
      )}
      <div className="catalog-grid">
        {filtered.map((m) => (
          <Card
            key={mediaKey(m)}
            media={m}
            id={`browse-${mediaKey(m)}`}
            open={() => open(m)}
            saved={saved.has(mediaKey(m))}
          />
        ))}
      </div>
      {busy && <Loading />}
      {more && !busy && (
        <Button
          id="browse-more"
          className="load-more"
          onClick={() => setPage(page + 1)}
        >
          More titles <ArrowRight size={22} />
        </Button>
      )}
      {!busy && !error && !filtered.length && (
        <Empty title="No titles in this selection">Try another category.</Empty>
      )}
    </main>
  );
}
