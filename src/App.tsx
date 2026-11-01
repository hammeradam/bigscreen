import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { homeQuery, seasonQuery } from "./features/catalog/queries";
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
  type Source,
} from "./types";
import {
  captureScroll,
  restoreScroll,
  type ViewMemory,
} from "./lib/viewMemory";
import { CatalogError } from "./lib/catalogRecovery";
import { isWatched } from "./lib/progress";
import { storage } from "./lib/storage";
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
import { directRequest } from "./platform/directTransport";
import { isDirectHost } from "./platform/runtime";
import type { RemoteCommand } from "./platform/directProtocol";
import { applyRemoteCommand } from "./features/phone/controller";
import { usePhoneRemote } from "./features/phone/PhoneRemoteProvider";
import { PhoneConnectButton } from "./features/phone/PhoneConnectButton";
import { Onboarding } from "./components/Onboarding";
import { PlaybackSetup } from "./components/PlaybackSetup";
import { ContinueWatching } from "./components/ContinueWatching";
import { Browse } from "./components/Browse";
import { Details } from "./components/Details";
import { Search } from "./components/Search";
import { Settings } from "./components/Settings";
import { Player } from "./components/Player";
import { SourceDialog } from "./features/playback/SourceDialog";
import { toPlayableTarget } from "./features/playback/session";
import { useLibrary } from "./app/useLibrary";
import { usePlaybackController } from "./features/playback/usePlaybackController";
import { EmbeddedPlayer } from "./components/EmbeddedPlayer";
import { ExternalPlayer } from "./components/ExternalPlayer";
import { consumePlayerDetails } from "./lib/playerReturn";
type Route = (
  | {
      page: "home" | "movies" | "tv" | "list" | "search" | "settings";
      focus?: string;
    }
  | { page: "details"; media: Media; focus?: string; initialSeason?: number }
) & { memory?: ViewMemory };
type CatalogFailureDetail = { error: CatalogError; client: object };
type Playback = {
  provider: "native";
  media: Media;
  episode?: Episode;
  source: Source;
  restart: boolean;
};
const initialFocus = (route: Route) =>
  route.focus ||
  (route.page === "details"
    ? route.media.type === "tv"
      ? "details-back"
      : "details-play"
    : route.page === "search"
      ? "key-A"
      : route.page === "settings"
        ? isDirectHost()
          ? "phone-connect"
          : "settings-token"
        : route.page === "home"
          ? "hero-details"
          : `nav-${route.page}`);
const emptyHome: { movies: Media[]; tv: Media[] } = { movies: [], tv: [] };
export default function App() {
  const queryClient = useQueryClient();
  const [preferences, setPreferences] = useState(defaults);
  const [connectionFailure, setConnectionFailure] = useState<CatalogError>();
  const [offline, setOffline] = useState(!navigator.onLine);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogScope, setCatalogScope] = useState("boot");
  const [onboardingStarted, setOnboardingStarted] = useState(false);
  const onboardingRef = useRef(onboardingStarted);
  const updateOnboardingStarted = (value: boolean) => {
    onboardingRef.current = value;
    setOnboardingStarted(value);
  };
  useLayoutEffect(() => {
    onboardingRef.current = onboardingStarted;
  }, [onboardingStarted]);
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState<Route[]>(() => {
    const previous = consumePlayerDetails();
    return previous
      ? [
          { page: "home" },
          {
            page: "details",
            media: previous.media,
            initialSeason: previous.season,
          },
        ]
      : [{ page: "home" }];
  });
  const historyRef = useRef(history);
  const updateHistory = (next: Route[] | ((current: Route[]) => Route[])) => {
    const value = typeof next === "function" ? next(historyRef.current) : next;
    historyRef.current = value;
    setHistory(value);
  };
  useLayoutEffect(() => {
    historyRef.current = history;
  }, [history]);
  const [, commitVersion] = useReducer((value: number) => value + 1, 0);
  const commitWaiters = useRef<Array<() => void>>([]);
  useLayoutEffect(() => {
    const waiters = commitWaiters.current;
    commitWaiters.current = [];
    for (const resolve of waiters) resolve();
  });
  const commit = useCallback(
    () =>
      new Promise<void>((resolve) => {
        commitWaiters.current.push(resolve);
        flushSync(() => commitVersion());
      }),
    [],
  );
  const dispatchRemote = useCallback(
    async (command: RemoteCommand) => {
      applyRemoteCommand(command);
      await commit();
    },
    [commit],
  );
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [exit, setExit] = useState(false);
  const exitRef = useRef(exit);
  const updateExit = (value: boolean) => {
    exitRef.current = value;
    setExit(value);
  };
  useLayoutEffect(() => {
    exitRef.current = exit;
  }, [exit]);
  const report = useCallback((message: string) => setError(message), []);
  const library = useLibrary();
  const { saved, progress, load, updateProgress } = library;
  const { controller, session } = usePlaybackController(
    preferences,
    progress,
    report,
  );
  const setup = session.kind === "setup" ? session.target : undefined;
  const sourceDialog = useMemo(
    () =>
      session.kind === "source-edit"
        ? { ...session.target, existing: session.existing }
        : undefined,
    [session],
  );
  const embedded =
    session.kind === "web" && session.provider === "vidsrc"
      ? session.target
      : undefined;
  const playback = useMemo(
    () =>
      session.kind === "native"
        ? {
            ...session.target,
            provider: session.provider,
            source: session.source,
            restart: session.restart,
          }
        : session.kind === "web" && session.provider === "cinezo"
          ? { ...session.target, provider: session.provider }
          : undefined,
    [session],
  );
  const [nextPlayback, setNextPlayback] = useState<Playback>();
  const [tabRevision, setTabRevision] = useState(0);
  const route = history[history.length - 1];
  const { registerDispatch, setEnabled: setPhoneEnabled } = usePhoneRemote();
  useLayoutEffect(
    () => registerDispatch(dispatchRemote),
    [registerDispatch, dispatchRemote],
  );
  useLayoutEffect(() => {
    setPhoneEnabled(!playback && !embedded);
  }, [setPhoneEnabled, playback, embedded]);
  const client = useMemo(() => {
    // Explicit recovery starts a fresh client even with unchanged credentials.
    void catalogRevision;
    return new CatalogClient(
      { token: preferences.token, language: preferences.language },
      catalogScope,
    );
  }, [preferences.token, preferences.language, catalogRevision, catalogScope]);
  const homeResult = useQuery({
    ...homeQuery(client),
    enabled: ready && client.live,
  });
  const home = homeResult.data ?? emptyHome;
  const loading = homeResult.isPending && client.live;
  const catalogError = !homeResult.data
    ? (homeResult.error?.message ?? "")
    : "";
  const homeLoading = route.page === "home" && loading;
  const viewMemory = useMemo<ViewMemory>(
    () => (route.memory?.client === client ? route.memory : { client }),
    [route, client],
  );
  useEffect(() => {
    let active = true;
    setNextPlayback(undefined);
    if (!playback?.episode || playback.provider !== "native") return;
    const current = playback;
    void (async () => {
      const episode = current.episode!;
      const episodes = await queryClient.fetchQuery(
        seasonQuery(client, current.media, episode.season),
      );
      let next = episodes.find((e) => e.number === episode.number + 1);
      if (!next) {
        const nextSeason = current.media.seasons?.find(
          (s) => s.number === episode.season + 1,
        );
        if (nextSeason)
          next = (
            await queryClient.fetchQuery(
              seasonQuery(client, current.media, nextSeason.number),
            )
          )[0];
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
  }, [playback, client, queryClient]);
  const recoverCatalog = () => {
    setConnectionFailure(undefined);
    setOffline(!navigator.onLine);
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    setCatalogRevision((value) => value + 1);
  };
  useEffect(() => {
    const failed = (event: Event) => {
      const detail = (event as CustomEvent<CatalogFailureDetail>).detail;
      if (detail.client === client) setConnectionFailure(detail.error);
    };
    const succeeded = (event: Event) => {
      const detail = (event as CustomEvent<{ client: object; path: string }>)
        .detail;
      if (detail.client === client)
        setConnectionFailure((previous) =>
          previous?.path === detail.path ? undefined : previous,
        );
    };
    const disconnected = () => setOffline(true);
    const connected = () => {
      setOffline(false);
      setConnectionFailure(undefined);
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      setCatalogRevision((value) => value + 1);
    };
    window.addEventListener("catalog-failure", failed);
    window.addEventListener("catalog-success", succeeded);
    window.addEventListener("offline", disconnected);
    window.addEventListener("online", connected);
    return () => {
      window.removeEventListener("catalog-failure", failed);
      window.removeEventListener("catalog-success", succeeded);
      window.removeEventListener("offline", disconnected);
      window.removeEventListener("online", connected);
    };
  }, [client, queryClient]);
  useEffect(() => setConnectionFailure(undefined), [preferences.token]);
  const savedKeys = useMemo(() => new Set(saved.map(mediaKey)), [saved]);
  useEffect(() => {
    registerRemote();
    Promise.all([storage.preferences(), load(), storage.catalogScope()])
      .then(([prefs, _library, scope]) => {
        setPreferences(prefs);
        setCatalogScope(scope);
      })
      .catch(() =>
        report(
          "Local storage is unavailable. Settings and progress cannot be saved. Enable IndexedDB and reload.",
        ),
      )
      .finally(() => setReady(true));
  }, [report, load]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useEffect(() => {
    if (!ready || sourceDialog || exit || setup) return;
    const focusedAtSchedule = document.activeElement;
    const timer = setTimeout(() => {
      if (
        document.querySelector(
          '[role="dialog"][aria-label="Connect your phone"]',
        )
      )
        return;
      const externalFocus = (fallback: string) =>
        isDirectHost()
          ? document.querySelector('[data-focus="cursor-retry"]')
            ? "cursor-retry"
            : "cursor-back"
          : fallback;
      if (!client.live)
        focusById(onboardingStarted ? "onboarding-token" : "onboarding-start");
      else if (embedded) focusById(externalFocus("embed-enter"));
      else if (playback)
        focusById(
          playback.provider === "cinezo"
            ? externalFocus("external-enter")
            : "player-toggle",
        );
      else {
        // A user may already have moved into the newly mounted page while
        // initial focus was waiting. Keep that deliberate selection.
        const active = document.activeElement;
        if (
          active !== focusedAtSchedule &&
          active instanceof HTMLElement &&
          active.dataset.focus
        )
          return;
        const viewport = document.querySelector<HTMLElement>(".scroll-page");
        if (viewport && !route.focus) viewport.scrollTop = 0;
        if (!homeLoading) {
          const restore = viewMemory.scroll;
          const focusRoute =
            route.memory && route.memory.client !== client
              ? { ...route, focus: undefined }
              : route;
          focusById(initialFocus(focusRoute), { preventScroll: !!restore });
          if (restore) restoreScroll(restore);
        }
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [
    route,
    ready,
    playback,
    embedded,
    sourceDialog,
    setup,
    exit,
    client,
    onboardingStarted,
    homeLoading,
    viewMemory,
  ]);
  const remember = () => (document.activeElement as HTMLElement)?.dataset.focus;
  const navigate = (next: Route) => {
    controller.cancelPending();
    viewMemory.scroll = captureScroll();
    const currentHistory = historyRef.current;
    const current = {
      ...currentHistory[currentHistory.length - 1],
      focus: remember(),
      memory: viewMemory,
    };
    updateHistory([...currentHistory.slice(0, -1), current, next]);
  };
  const tab = (page: Route["page"]) => {
    if (page === "details") return;
    controller.cancelPending();
    queryClient.removeQueries({
      predicate: (query) =>
        query.queryKey[0] === "catalog" &&
        ["browse", "search"].includes(String(query.queryKey[3])),
    });
    setTabRevision((revision) => revision + 1);
    updateHistory([{ page }]);
  };
  const back = () => {
    const active = controller.store.state;
    const currentHistory = historyRef.current;
    const currentRoute = currentHistory[currentHistory.length - 1];
    controller.cancelPending();
    if (["setup", "source-edit", "web", "native"].includes(active.kind)) return;
    if (exitRef.current) {
      updateExit(false);
      return;
    }
    if (!client.live && onboardingRef.current) {
      updateOnboardingStarted(false);
      return;
    }
    if (
      currentRoute.page === "search" &&
      document.querySelector('[data-keyboard-open="true"]')
    ) {
      window.dispatchEvent(new Event("close-keyboard"));
      return;
    }
    if (currentHistory.length > 1) {
      updateHistory(currentHistory.slice(0, -1));
      return;
    }
    if (currentRoute.page !== "home") {
      updateHistory([{ page: "home" }]);
      return;
    }
    updateExit(true);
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
      setToast(
        (await library.toggleSaved(media))
          ? "Added to My List"
          : "Removed from My List",
      );
    } catch {
      report("Your list could not be saved. Please try again.");
    }
  };
  const configureNative = async (media: Media, episode?: Episode) => {
    try {
      await controller.openSource(toPlayableTarget(media, episode));
    } catch (error) {
      report(
        error instanceof Error
          ? error.message
          : "The player could not be opened.",
      );
    }
  };
  const resumeNative = async (media: Media, episode?: Episode) => {
    try {
      await controller.requestPlay(
        toPlayableTarget(media, episode),
        "native",
        true,
      );
    } catch (error) {
      report(
        error instanceof Error
          ? error.message
          : "The player could not be opened.",
      );
    }
  };
  const play = async (
    media: Media,
    episode?: Episode,
    provider = preferences.playbackProvider,
  ) => {
    try {
      await controller.requestPlay(toPlayableTarget(media, episode), provider);
    } catch (error) {
      report(
        error instanceof Error
          ? error.message
          : "The player could not be opened.",
      );
    }
  };
  const savePreferences = async (next: Preferences) => {
    try {
      await storage.setPreferences(next);
      const scope = await storage.catalogScope();
      if (scope !== catalogScope) {
        await queryClient.cancelQueries({ queryKey: ["catalog"] });
        queryClient.removeQueries({ queryKey: ["catalog"] });
      }
      setCatalogScope(scope);
      setPreferences(next);
      if (!next.token.trim()) {
        updateOnboardingStarted(false);
        updateHistory([{ page: "home" }]);
      }
      return true;
    } catch {
      report(
        "Preferences could not be saved. Your previous settings are unchanged.",
      );
      return false;
    }
  };
  const markWatched = async (media: Media, episode?: Episode) => {
    try {
      setToast(
        (await library.markWatched({ media, episode }))
          ? "Marked as watched"
          : "Marked unwatched",
      );
    } catch {
      report("Watched status could not be saved. Please try again.");
    }
  };
  const inProgress = progress
    .filter((p) => p.seconds > 0 && !isWatched(p))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const hero = home.movies[0];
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
      {!client.live && <PhoneConnectButton />}
      {client.live && !playback && !embedded && (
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
              TMDB
            </span>
            <Button
              id="nav-search"
              className={`search-nav ${route.page === "search" ? "nav-active" : ""}`}
              onClick={() => tab("search")}
              aria-label="Search"
              aria-current={route.page === "search" ? "page" : undefined}
            >
              <SearchIcon /> Search
            </Button>
            <Button
              id="nav-settings"
              className={`icon-button ${route.page === "settings" ? "nav-active" : ""}`}
              onClick={() => tab("settings")}
              aria-label="Settings"
              aria-current={route.page === "settings" ? "page" : undefined}
            >
              <Settings2 />
            </Button>
          </div>
        </header>
      )}
      {!client.live ? (
        <Onboarding
          started={onboardingStarted}
          start={updateOnboardingStarted}
          connect={async (token) => {
            const saved = await savePreferences({
              ...preferences,
              token,
              playbackSetupComplete: false,
            });
            if (saved) updateHistory([{ page: "home" }]);
            return saved;
          }}
        />
      ) : embedded ? (
        <EmbeddedPlayer
          key={playbackKey(embedded.media, embedded.episode)}
          {...embedded}
          back={back}
          native={() => {
            const current = embedded;
            void configureNative(current.media, current.episode);
          }}
        />
      ) : playback ? (
        // Honor the player chosen for this playback session.
        playback.provider === "cinezo" ? (
          <ExternalPlayer
            key={playbackKey(playback.media, playback.episode)}
            media={playback.media}
            episode={playback.episode}
            back={back}
            native={() => {
              const current = playback;
              void configureNative(current.media, current.episode);
            }}
          />
        ) : (
          <Player
            key={`${playback.source.key}-${playback.source.url}`}
            {...playback}
            preferences={preferences}
            initialProgress={progress.find(
              (p) => p.key === playback.source.key,
            )}
            next={nextPlayback?.episode}
            onNext={() => {
              if (nextPlayback)
                controller.startNext(
                  toPlayableTarget(nextPlayback.media, nextPlayback.episode),
                  nextPlayback.source,
                  nextPlayback.restart,
                );
            }}
            back={back}
            edit={() => {
              const current = playback;
              void configureNative(current.media, current.episode);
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
                    onClick={() => void homeResult.refetch()}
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
                  <div className="eyebrow featured-label">
                    TONIGHT’S SPOTLIGHT
                  </div>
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
                <ContinueWatching
                  items={inProgress}
                  resume={(entry) => resumeNative(entry.media, entry.episode)}
                  removeProgress={library.removeProgress}
                  watchProgress={library.watchProgress}
                  undoRemove={library.undoRemove}
                />
                <Shelf
                  title="Trending this week"
                  subtitle="Find your next great watch"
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
                <Shelf title="One more episode">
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
          key={`${catalogRevision}-${mediaKey(route.media)}`}
          media={route.media}
          initialSeason={route.initialSeason}
          client={client}
          back={back}
          open={open}
          play={play}
          options={configureNative}
          saved={savedKeys}
          toggle={toggleSaved}
          progress={progress}
          markWatched={markWatched}
        />
      ) : route.page === "search" ? (
        <Search
          key={`${catalogRevision}-${tabRevision}-${preferences.language}-${preferences.token}`}
          client={client}
          open={open}
          saved={savedKeys}
          memory={viewMemory}
        />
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
          memory={viewMemory}
          key={`${catalogRevision}-${tabRevision}-${route.page}-${preferences.language}-${preferences.token}`}
          type={route.page === "tv" ? "tv" : "movie"}
          client={client}
          open={open}
          saved={savedKeys}
        />
      )}

      {sourceDialog && (
        <SourceDialog
          {...sourceDialog}
          onClose={controller.exit}
          report={report}
          start={(source, restart) =>
            controller.startSource(source, restart, session)
          }
        />
      )}
      {exit && (
        <Modal
          label="Leave CineSphere"
          initial="exit-stay"
          onClose={() => updateExit(false)}
        >
          <h2>Stay for another story?</h2>
          <p>
            {window.tizen || isDirectHost()
              ? "You can leave CineSphere and return to your TV."
              : "You’re in the browser preview. Close this tab whenever you’re ready."}
          </p>
          <div className="actions">
            <Button
              id="exit-stay"
              className="primary"
              onClick={() => updateExit(false)}
            >
              Keep browsing
            </Button>
            {(window.tizen || isDirectHost()) && (
              <Button
                id="exit-confirm"
                onClick={() => {
                  try {
                    if (isDirectHost()) {
                      void directRequest("/tv/exit", {}).catch(() =>
                        report(
                          "The TV could not close the app. Use your remote’s Home button.",
                        ),
                      );
                    } else
                      window.tizen?.application?.getCurrentApplication().exit();
                  } catch {
                    report(
                      "The TV could not close the app. Use your remote’s Home button.",
                    );
                    updateExit(false);
                  }
                }}
              >
                Exit app
              </Button>
            )}
          </div>
        </Modal>
      )}
      {setup && (
        <PlaybackSetup
          current={preferences.playbackProvider}
          cancel={controller.exit}
          complete={(provider) =>
            controller.completeSetup(provider, () =>
              savePreferences({
                ...preferences,
                playbackProvider: provider,
                playbackSetupComplete: true,
              }),
            )
          }
        />
      )}
      {client.live &&
        !playback &&
        !embedded &&
        !setup &&
        (offline || connectionFailure) && (
          <div className="recovery-banner" role="status">
            <span>
              {offline
                ? "You’re offline. Saved catalog information may still be available. We’ll retry when you reconnect."
                : connectionFailure?.message}
            </span>
            <Button id="connection-retry" onClick={recoverCatalog}>
              Try connection again
            </Button>
            <Button id="connection-settings" onClick={() => tab("settings")}>
              Connection settings
            </Button>
          </div>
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
      <img src="./logo.png" alt="" />
      <span>
        CineSphere<span className="brand-dot">.</span>
      </span>
    </span>
  );
}
