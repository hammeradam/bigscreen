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
import { homeQuery } from "./features/catalog/queries";
import {
  Search as SearchIcon,
  Settings2,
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
} from "./types";
import {
  captureScroll,
  restoreScroll,
  type ViewMemory,
} from "./lib/viewMemory";
import { CatalogError } from "./lib/catalogRecovery";
import { isWatched } from "./lib/progress";
import { storage } from "./lib/storage";
import { CatalogClient } from "./lib/tmdb";
import { focusById, moveFocus, registerRemote } from "./lib/remote";
import { Button, Loading, Modal } from "./components/UI";
import { Brand } from "./components/Brand";
import { directRequest } from "./platform/directTransport";
import { isDirectHost } from "./platform/runtime";
import type { RemoteCommand } from "./platform/directProtocol";
import { applyRemoteCommand } from "./features/phone/controller";
import { usePhoneRemoteActions } from "./features/phone/PhoneRemoteProvider";
import { PhoneConnectButton } from "./features/phone/PhoneConnectButton";
import { Onboarding } from "./features/onboarding/Onboarding";
import { PlaybackSetup } from "./features/playback/PlaybackSetup";
import { Browse } from "./features/catalog/Browse";
import { Details } from "./features/catalog/Details";
import { Search } from "./features/catalog/Search";
import { Settings } from "./features/settings/Settings";
import { Player } from "./features/playback/Player";
import { HomePage } from "./features/home/HomePage";
import { MyListPage } from "./features/library/MyListPage";
import { SourceDialog } from "./features/playback/SourceDialog";
import { toPlayableTarget } from "./features/playback/session";
import { useLibrary } from "./app/useLibrary";
import { usePlaybackController } from "./features/playback/usePlaybackController";
import { useNextPlayback } from "./features/playback/useNextPlayback";
import { usePlaybackActions } from "./features/playback/usePlaybackActions";
import { EmbeddedPlayer } from "./features/playback/EmbeddedPlayer";
import { ExternalPlayer } from "./features/playback/ExternalPlayer";
import { consumePlayerDetails } from "./lib/playerReturn";
import {
  createNavigationStore,
  type NavigationPorts,
  type Route,
} from "./app/navigation";
import { useNavigation } from "./app/useNavigation";
type CatalogFailureDetail = { error: CatalogError; client: object };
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
  if (import.meta.env.DEV) {
    const debug = window as unknown as { cinesphereRenders?: number };
    debug.cinesphereRenders = (debug.cinesphereRenders ?? 0) + 1;
  }
  const queryClient = useQueryClient();
  const [preferences, setPreferences] = useState(defaults);
  const [connectionFailure, setConnectionFailure] = useState<CatalogError>();
  const [offline, setOffline] = useState(!navigator.onLine);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogScope, setCatalogScope] = useState("boot");
  const [ready, setReady] = useState(false);
  const navigationPorts = useRef<NavigationPorts>();
  const [navigation] = useState(() => {
    const previous = consumePlayerDetails();
    const initial: Route[] = previous
      ? [
          { page: "home" },
          {
            page: "details",
            media: previous.media,
            initialSeason: previous.season,
          },
        ]
      : [{ page: "home" }];
    return createNavigationStore(initial, () => navigationPorts.current!);
  });
  const {
    route,
    exit,
    onboardingStarted,
    tabRevision,
    navigate,
    back,
    selectTab,
    rememberDetails,
    setOnboardingStarted,
    clearExit,
  } = useNavigation(navigation);
  const tab = selectTab;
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
  const waitForFocus = useCallback(
    () =>
      new Promise<void>((resolve) => {
        let finished = false;
        let timer: ReturnType<typeof setTimeout>;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          resolve();
        };
        timer = setTimeout(finish, 250);
        const started = performance.now();
        const check = () => {
          const active = document.activeElement as HTMLElement | null;
          if (active?.dataset.focus || performance.now() - started >= 250)
            finish();
          else requestAnimationFrame(check);
        };
        check();
      }),
    [],
  );
  const dispatchRemote = useCallback(
    async (command: RemoteCommand) => {
      applyRemoteCommand(command);
      await commit();
      // Route focus is restored on a short timer. Wait for a focusable
      // destination before a later batched key acts on the wrong screen.
      if (command.type === "key") await waitForFocus();
    },
    [commit, waitForFocus],
  );
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const report = useCallback((message: string) => setError(message), []);
  const library = useLibrary();
  const { saved, progress, load, updateProgress } = library;
  const navigationGeneration = useCallback(
    () => navigation.store.state.generation,
    [navigation],
  );
  const { controller, session } = usePlaybackController(
    preferences,
    progress,
    report,
    navigationGeneration,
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
  const { registerDispatch, setEnabled: setPhoneEnabled } =
    usePhoneRemoteActions();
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
  const nextPlayback = useNextPlayback(
    playback?.provider === "native" ? playback : undefined,
    client,
    queryClient,
  );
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
  navigationPorts.current = {
    playbackActive: () =>
      ["setup", "source-edit", "web", "native"].includes(
        controller.store.state.kind,
      ),
    cancelPlayback: () => controller.cancelPending(),
    resetCatalog: () =>
      queryClient.removeQueries({
        predicate: (query) =>
          query.queryKey[0] === "catalog" &&
          ["browse", "search"].includes(String(query.queryKey[3])),
      }),
    clientLive: () => client.live,
    currentMemory: (current) =>
      current === route
        ? viewMemory
        : current.memory?.client === client
          ? current.memory
          : { client },
    captureScroll,
    rememberFocus: () => (document.activeElement as HTMLElement)?.dataset.focus,
    closeKeyboard: () => {
      if (!document.querySelector('[data-keyboard-open="true"]')) return false;
      window.dispatchEvent(new Event("close-keyboard"));
      return true;
    },
  };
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
  const focusState = useRef({ client, viewMemory });
  useLayoutEffect(() => {
    focusState.current = { client, viewMemory };
  });
  useEffect(() => {
    const { client: focusClient, viewMemory: focusMemory } = focusState.current;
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
      if (!focusClient.live)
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
          const restore = focusMemory.scroll;
          const focusRoute =
            route.memory && route.memory.client !== focusClient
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
    onboardingStarted,
    homeLoading,
  ]);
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
  const { configureNative, resumeNative, play } = usePlaybackActions(
    controller,
    preferences,
    report,
  );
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
        setOnboardingStarted(false);
        tab("home");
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
          start={setOnboardingStarted}
          connect={async (token) => {
            const saved = await savePreferences({
              ...preferences,
              token,
              playbackSetupComplete: false,
            });
            if (saved) tab("home");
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
        <HomePage
          loading={loading}
          error={catalogError}
          hero={hero}
          home={home}
          saved={savedKeys}
          inProgress={inProgress}
          open={open}
          toggleSaved={toggleSaved}
          browse={() => tab("movies")}
          retry={() => void homeResult.refetch()}
          settings={() => tab("settings")}
          resume={resumeNative}
          removeProgress={library.removeProgress}
          watchProgress={library.watchProgress}
          undoRemove={library.undoRemove}
        />
      ) : route.page === "details" ? (
        <Details
          external={preferences.playbackProvider !== "native"}
          key={`${catalogRevision}-${mediaKey(route.media)}`}
          media={route.media}
          initialSeason={route.initialSeason ?? route.memory?.details?.season}
          client={client}
          back={back}
          open={open}
          play={play}
          options={configureNative}
          saved={savedKeys}
          toggle={toggleSaved}
          progress={progress}
          markWatched={markWatched}
          onSeasonChange={rememberDetails}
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
        <MyListPage saved={saved} open={open} browse={() => tab("movies")} />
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
        <Modal label="Leave CineSphere" initial="exit-stay" onClose={clearExit}>
          <h2>Stay for another story?</h2>
          <p>
            {window.tizen || isDirectHost()
              ? "You can leave CineSphere and return to your TV."
              : "You’re in the browser preview. Close this tab whenever you’re ready."}
          </p>
          <div className="actions">
            <Button id="exit-stay" className="primary" onClick={clearExit}>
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
                    clearExit();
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
