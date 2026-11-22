import {
  useStreamReturn,
  skipStreamOnce,
} from "./features/playback/streamReturn";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  catalogKeys,
  detailsQuery,
  homeQuery,
  isCatalogTabQuery,
  seasonQuery,
} from "./features/catalog/queries";
import {
  Search as SearchIcon,
  Settings2,
  Check,
  CircleHelp,
} from "lucide-react";
import {
  mediaKey,
  playbackKey,
  type Media,
  type Episode,
  type Preferences,
} from "./types";
import { captureScroll, type ViewMemory } from "./lib/viewMemory";
import { isContinuing, isWatched } from "./lib/progress";
import { clock } from "./lib/media";
import { storage } from "./lib/storage";
import { Button, Loading, Modal } from "./components/UI";
import { Brand } from "./components/Brand";
import { directRequest } from "./platform/directTransport";
import { isDirectHost } from "./platform/runtime";
import type { RemoteCommand } from "./platform/directProtocol";
import { postNativeMessage } from "./platform/nativeBridge";
import { setPhoneNotice } from "./features/phone/controller";
import {
  nativeNowPlaying,
  publishNowPlaying,
} from "./features/phone/nowPlaying";
import {
  catalogTokenMessage,
  libraryMessage,
  progressMessage,
} from "./features/phone/handover";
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
import { useAppBootstrap } from "./app/useAppBootstrap";
import { useCatalogConnection } from "./app/useCatalogConnection";
import { useGlobalKeys } from "./app/useGlobalKeys";
import { useRemoteCommandChannel } from "./app/useRemoteCommandChannel";
import { useRouteFocus } from "./app/useRouteFocus";
const emptyHome: { movies: Media[]; tv: Media[] } = { movies: [], tv: [] };
export default function App() {
  if (import.meta.env.DEV) {
    const debug = window as unknown as { cinesphereRenders?: number };
    debug.cinesphereRenders = (debug.cinesphereRenders ?? 0) + 1;
  }
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const report = useCallback((message: string) => setError(message), []);
  const followsQuery = useQuery({
    queryKey: ["library", "show-follows"],
    queryFn: () => storage.showFollows(),
  });
  const library = useLibrary();
  const { saved, progress, load, updateProgress, rememberExternalStart } =
    library;
  const episodeHistoryQuery = useQuery({
    queryKey: [
      "library",
      "episode-history",
      progress.map((p) => `${p.key}:${p.updatedAt}:${p.watched}`).join("|"),
    ],
    queryFn: () => storage.episodeHistory(),
  });
  const { preferences, setPreferences, catalogScope, setCatalogScope, ready } =
    useAppBootstrap(load, report);
  const navigationPorts = useRef<NavigationPorts>();
  const [initial] = useState(() => {
    const streamReturn =
      new URL(location.href).searchParams.get("streamReturn") === "1";
    const previous = consumePlayerDetails();
    if (streamReturn) {
      const url = new URL(location.href);
      url.searchParams.delete("streamReturn");
      history.replaceState(null, "", url);
    }
    return {
      streamReturn,
      routes: (previous?.media
        ? [
            { page: "home" },
            {
              page: "details",
              media: previous.media,
              initialSeason: previous.season,
            },
          ]
        : [{ page: "home" }]) as Route[],
      next: previous?.next,
      cast: previous?.cast,
    };
  });
  const [navigation] = useState(() =>
    createNavigationStore(initial.routes, () => navigationPorts.current!),
  );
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
  useStreamReturn(controller, ready, initial.streamReturn, report);
  const setup = session.kind === "setup" ? session.target : undefined;
  const sourceDialog = useMemo(
    () =>
      session.kind === "source-edit"
        ? { ...session.target, existing: session.existing }
        : undefined,
    [session],
  );
  const embedded =
    session.kind === "web" && session.provider !== "cinezo"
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
          ? {
              ...session.target,
              provider: session.provider,
              restart: session.restart,
            }
          : undefined,
    [session],
  );
  const { registerDispatch, setEnabled: setPhoneEnabled } =
    usePhoneRemoteActions();
  const {
    client,
    catalogRevision,
    connectionFailure,
    offline,
    recoverCatalog,
  } = useCatalogConnection(
    preferences.token,
    preferences.language,
    catalogScope,
  );
  const handleCast = useCallback(
    async (command: RemoteCommand) => {
      if (!command.action || !command.titleType || !command.titleId) return;
      const stub = { type: command.titleType, id: command.titleId } as Media;
      try {
        const media = await queryClient.fetchQuery(detailsQuery(client, stub));
        if (command.action === "open") {
          navigate({
            page: "details",
            media,
            initialSeason: command.season ?? undefined,
          });
          return;
        }
        if (command.titleType === "tv") {
          if (!command.season || !command.episode)
            throw new Error("Choose an episode before casting.");
          const episodes = await queryClient.fetchQuery(
            seasonQuery(client, media, command.season),
          );
          const episode = episodes.find(
            (item) => item.number === command.episode,
          );
          if (!episode) throw new Error("That episode is not available.");
          await controller.requestPlay(
            { media: { ...media, type: "tv" }, episode },
            typeof command.restart === "boolean"
              ? (progress.find((p) => p.key === playbackKey(media, episode))
                  ?.provider ?? "native")
              : (progress.find((p) => p.key === playbackKey(media, episode))
                  ?.provider ?? preferences.playbackProvider),
            false,
            command.restart,
          );
        } else {
          await controller.requestPlay(
            { media: { ...media, type: "movie" } },
            typeof command.restart === "boolean"
              ? (progress.find((p) => p.key === playbackKey(media))?.provider ??
                  "native")
              : (progress.find((p) => p.key === playbackKey(media))?.provider ??
                  preferences.playbackProvider),
            false,
            command.restart,
          );
        }
      } catch (error) {
        setPhoneNotice(
          error instanceof Error
            ? error.message
            : "The TV could not open that title.",
        );
      }
    },
    [
      client,
      controller,
      navigate,
      preferences.playbackProvider,
      queryClient,
      progress,
    ],
  );
  const startedCast = useRef(false);
  useEffect(() => {
    if (!ready || !client.live || !initial.cast || startedCast.current) return;
    startedCast.current = true;
    void handleCast(initial.cast);
  }, [ready, client.live, initial.cast, handleCast]);
  const nextAction = useRef<() => void>(() => {});
  const handleNext = useCallback(() => nextAction.current(), []);
  const startedNext = useRef(false);
  const [nextAttempt, setNextAttempt] = useState(0);
  useRemoteCommandChannel({
    registerDispatch,
    setEnabled: setPhoneEnabled,
    enabled: !playback && !embedded,
    onCast: handleCast,
    onNext: handleNext,
    onShow: async (command) => {
      if (command.titleType !== "tv" || !command.titleId) return;
      if (command.action === "follow" || command.action === "unfollow") {
        const following = command.action === "follow";
        await storage.setShowFollow(command.titleId, following, following);
        await queryClient.invalidateQueries({
          queryKey: ["library", "show-follows"],
        });
      } else if (
        (command.action === "watched" || command.action === "unwatched") &&
        command.season &&
        command.episode
      ) {
        const media = await client.details({
          id: command.titleId,
          type: "tv",
        } as Media);
        const episodes = await client.episodes(media, command.season);
        const episode = episodes.find((e) => e.number === command.episode);
        if (!episode) throw Error("Episode not found.");
        const current =
          (await storage.episodeHistory()).find(
            (e) => e.key === playbackKey(media, episode),
          )?.watched ?? false;
        if (current !== (command.action === "watched"))
          await library.markWatched({ media, episode });
      }
      await queryClient.invalidateQueries({ queryKey: ["show-reminders"] });
    },
  });
  useEffect(() => {
    postNativeMessage(
      catalogTokenMessage(preferences.token, preferences.language),
    );
  }, [preferences.token, preferences.language]);
  useEffect(() => {
    postNativeMessage(progressMessage(progress, episodeHistoryQuery.data));
  }, [progress, episodeHistoryQuery.data]);
  useEffect(() => {
    const publish = () => {
      postNativeMessage(libraryMessage(saved, progress, followsQuery.data));
      postNativeMessage(progressMessage(progress, episodeHistoryQuery.data));
      postNativeMessage(
        catalogTokenMessage(preferences.token, preferences.language),
      );
    };
    publish();
    window.addEventListener("cinesphere-native-ready", publish);
    return () => window.removeEventListener("cinesphere-native-ready", publish);
  }, [
    saved,
    progress,
    preferences.token,
    preferences.language,
    followsQuery.data,
    episodeHistoryQuery.data,
  ]);
  const onProviderStart = useCallback(
    async (
      media: Media,
      episode: Episode | undefined,
      provider: "vidsrc" | "cinezo" | "vidlink" | "vidy",
      restart = false,
    ) => {
      await rememberExternalStart(media, episode, provider, restart);
      postNativeMessage(
        libraryMessage(
          await storage.saved(),
          await storage.progress(),
          await storage.showFollows(),
        ),
      );
    },
    [rememberExternalStart],
  );
  const nextPlayback = useNextPlayback(
    playback?.provider === "native" ? playback : undefined,
    client,
    queryClient,
  );
  const startNextPlayback = useCallback(() => {
    if (!nextPlayback) return;
    const target = toPlayableTarget(nextPlayback.media, nextPlayback.episode);
    if (
      playback?.provider === "native" &&
      (playback.source.playlist || playback.source.dash || playback.source.hls)
    ) {
      void controller.requestPlay(
        target,
        playback.source.captureProvider ?? "vidsrc",
        true,
        false,
      );
    } else
      controller.startNext(target, nextPlayback.source, nextPlayback.restart);
  }, [controller, nextPlayback, playback]);
  useEffect(() => {
    nextAction.current = startNextPlayback;
  }, [startNextPlayback]);
  useEffect(() => {
    const target = initial.next;
    if (!ready || !client.live || !target || startedNext.current) return;
    startedNext.current = true;
    void (async () => {
      let media: Media | undefined;
      try {
        media = await queryClient.fetchQuery(
          detailsQuery(client, { type: "tv", id: target.id } as Media),
        );
        const episodes = await queryClient.fetchQuery(
          seasonQuery(client, media, target.season),
        );
        const episode = episodes.find((item) => item.number === target.episode);
        if (!episode) throw new Error("That episode is not available.");
        await controller.requestPlay(
          { media: { ...media, type: "tv" }, episode },
          "vidsrc",
        );
        report("");
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "The TV could not open that title.";
        setPhoneNotice(message);
        // Surface the failure on the TV too: without this the phone's accepted
        // Next silently leaves the TV on the restored screen.
        report(message);
        if (media) {
          navigate({ page: "details", media, initialSeason: target.season });
          return;
        }
        // The one-shot target is consumed by the initial render, so re-run the
        // effect once instead of leaving Next permanently dead.
        if (nextAttempt < 1) {
          startedNext.current = false;
          setNextAttempt((attempt) => attempt + 1);
        }
      }
    })();
  }, [
    client,
    controller,
    initial.next,
    navigate,
    nextAttempt,
    queryClient,
    ready,
    report,
  ]);
  useEffect(() => {
    publishNowPlaying(
      playback?.provider === "native"
        ? nativeNowPlaying(
            playback.media,
            playback.episode,
            Boolean(nextPlayback),
          )
        : null,
    );
    return () => publishNowPlaying(null);
  }, [playback, nextPlayback]);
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
      queryClient.removeQueries({ predicate: isCatalogTabQuery }),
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
  const savedKeys = useMemo(() => new Set(saved.map(mediaKey)), [saved]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useRouteFocus({
    route,
    ready,
    playback,
    embedded,
    sourceDialog,
    setup,
    exit,
    onboardingStarted,
    homeLoading,
    client,
    viewMemory,
  });
  useGlobalKeys(back);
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
        await queryClient.cancelQueries({ queryKey: catalogKeys.root });
        queryClient.removeQueries({ queryKey: catalogKeys.root });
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
      await queryClient.invalidateQueries({ queryKey: ["show-reminders"] });
    } catch {
      report("Watched status could not be saved. Please try again.");
    }
  };
  const inProgress = progress
    .filter(isContinuing)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const hero = home.movies[0] ?? home.tv[0];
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
          provider={
            session.kind === "web" && session.provider !== "cinezo"
              ? session.provider
              : "vidsrc"
          }
          key={playbackKey(embedded.media, embedded.episode)}
          {...embedded}
          restart={session.kind === "web" && session.restart}
          startAt={
            session.kind === "web" && session.restart
              ? 0
              : (progress.find(
                  (entry) =>
                    entry.key ===
                      playbackKey(embedded.media, embedded.episode) &&
                    !isWatched(entry),
                )?.seconds ?? 0)
          }
          onStart={onProviderStart}
          client={client}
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
            restart={playback.restart}
            startAt={
              progress.find(
                (p) =>
                  p.key === playbackKey(playback.media, playback.episode) &&
                  !isWatched(p),
              )?.seconds ?? 0
            }
            onStart={onProviderStart}
            key={playbackKey(playback.media, playback.episode)}
            client={client}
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
            onNext={startNextPlayback}
            back={back}
            edit={() => {
              const current = playback;
              if (
                current.provider === "native" &&
                (current.source.playlist ||
                  current.source.dash ||
                  current.source.hls)
              ) {
                skipStreamOnce(
                  current.source.key,
                  current.source.captureProvider ?? "vidsrc",
                );
                void controller.requestPlay(
                  toPlayableTarget(current.media, current.episode),
                  current.source.captureProvider ?? "vidsrc",
                  true,
                  false,
                );
              } else void configureNative(current.media, current.episode);
            }}
            report={report}
            onProgress={updateProgress}
          />
        )
      ) : route.page === "home" ? (
        <HomePage
          client={client}
          loading={loading}
          refreshing={homeResult.isFetching}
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
          resume={(media, episode) => {
            const entry = inProgress.find(
              (p) => p.key === playbackKey(media, episode),
            );
            if (entry?.provider) void play(media, episode, entry.provider);
            else void resumeNative(media, episode);
          }}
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
        <MyListPage
          key={`${catalogRevision}-${tabRevision}`}
          memory={viewMemory}
          saved={saved}
          open={open}
          browse={() => tab("movies")}
        />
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

      {(session.kind === "resume" || session.kind === "web-resume") && (
        <Modal
          label="Continue watching"
          initial="resume-continue"
          onClose={controller.exit}
        >
          <div className="resume-dialog">
            <h2>Continue watching</h2>
            <p className="resume-title">{session.target.media.title}</p>
            {session.target.episode && (
              <p className="resume-episode">
                Season {session.target.episode.season} · Episode{" "}
                {session.target.episode.number}
                {session.target.episode.title
                  ? ` · ${session.target.episode.title}`
                  : ""}
              </p>
            )}
            <p className="resume-position">
              Saved at {clock(session.position)}
            </p>
            <div className="actions resume-actions">
              <Button
                id="resume-continue"
                className="primary"
                onClick={() => controller.chooseResume(false)}
              >
                Continue watching
              </Button>
              <Button
                id="resume-restart"
                onClick={() => controller.chooseResume(true)}
              >
                Start over
              </Button>
              <Button id="resume-cancel" onClick={controller.exit}>
                Cancel
              </Button>
            </div>
          </div>
        </Modal>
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
            {isDirectHost()
              ? "You can leave CineSphere and return to your TV."
              : "You’re in the browser preview. Close this tab whenever you’re ready."}
          </p>
          <div className="actions">
            <Button id="exit-stay" className="primary" onClick={clearExit}>
              Keep browsing
            </Button>
            {isDirectHost() && (
              <Button
                id="exit-confirm"
                onClick={() => {
                  void directRequest("/tv/exit", {}).catch(() =>
                    report(
                      "The TV could not close the app. Use your remote’s Home button.",
                    ),
                  );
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
