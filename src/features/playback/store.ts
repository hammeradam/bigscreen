import { createStore } from "@tanstack/react-store";
import {
  playbackKey,
  type Preferences,
  type Source,
  type StreamVariant,
} from "../../types";
import { validateMediaUrl } from "../../lib/media";
import { messageOf } from "../../lib/errors";
import {
  webProviderUrl,
  type CaptureProvider,
  type WebProvider,
} from "../../lib/providers";
import { providerCapabilities } from "./capabilities";
import type { PlayableTarget, PlaybackState, StreamRecovery } from "./session";
type Provider = Preferences["playbackProvider"];
export type PlaybackPorts = {
  source: (key: string) => Promise<Source | undefined>;
  preferences: () => Preferences;
  position?: (target: PlayableTarget) => number;
  restart: (target: PlayableTarget) => boolean;
  report: (message: string) => void;
  navigationGeneration?: () => number;
};
export function createPlaybackController(ports: PlaybackPorts) {
  const store = createStore<PlaybackState>({ kind: "idle" });
  let generation = 0;
  let setupSaving: number | undefined;
  const navigation = () => ports.navigationGeneration?.() ?? 0;
  const transition = (state: PlaybackState) => {
    generation++;
    store.setState(() => state);
    return generation;
  };
  const cancelPending = () => {
    transition({ kind: "idle" });
  };
  const readSource = async (
    target: PlayableTarget,
    edit: boolean,
    restartChoice?: boolean,
  ) => {
    const operation = transition({ kind: "preparing", target });
    const startedNavigation = navigation();
    try {
      const source = await ports.source(
        playbackKey(target.media, target.episode),
      );
      if (operation !== generation || startedNavigation !== navigation()) {
        if (operation === generation) transition({ kind: "idle" });
        return;
      }
      let valid = !!source;
      if (source) {
        try {
          validateMediaUrl(source.url);
          if (source.subtitleUrl) validateMediaUrl(source.subtitleUrl);
        } catch {
          valid = false;
        }
      }
      if (edit || !valid || !source) {
        transition({ kind: "source-edit", target, existing: source });
      } else if (
        restartChoice === undefined &&
        (ports.position?.(target) ?? 0) > 0 &&
        !ports.restart(target)
      ) {
        transition({
          kind: "resume",
          target,
          source,
          position: ports.position!(target),
        });
      } else {
        transition({
          kind: "native",
          provider: "native",
          target,
          source,
          restart: restartChoice ?? ports.restart(target),
        });
      }
    } catch {
      if (operation !== generation || startedNavigation !== navigation()) {
        if (operation === generation) transition({ kind: "idle" });
        return;
      }
      cancelPending();
      ports.report("Playback settings could not be read from this device.");
    }
  };
  const requestPlay = async (
    target: PlayableTarget,
    provider: Provider,
    prepared = false,
    restartChoice?: boolean,
  ) => {
    if (!prepared && ports.preferences().playbackSetupComplete === false) {
      transition({ kind: "setup", target });
    } else if (providerCapabilities[provider].requiresSource) {
      await readSource(target, false, restartChoice);
    } else if (provider !== "native") {
      try {
        if (provider !== "cinezo")
          webProviderUrl(provider, target.media, target.episode);
        if (
          restartChoice === undefined &&
          (ports.position?.(target) ?? 0) > 0 &&
          !ports.restart(target)
        ) {
          transition({
            kind: "web-resume",
            provider,
            target,
            position: ports.position!(target),
          });
          return;
        }
        transition({
          kind: "web",
          provider,
          target,
          ...(restartChoice === undefined ? {} : { restart: restartChoice }),
        });
      } catch (error) {
        cancelPending();
        ports.report(
          messageOf(error, "The external player could not be opened."),
        );
      }
    }
  };
  return {
    store,
    startCaptured(
      target: PlayableTarget,
      playlist: string,
      restart: boolean,
      stream?: {
        launchId: string;
        subtitleLabels: string[];
        variants?: StreamVariant[];
        dash?: Source["dash"];
        hls?: Source["hls"];
        provider?: Source["captureProvider"];
        resumeAt?: number;
        failedSources?: CaptureProvider[];
      },
    ) {
      transition({
        kind: "native",
        provider: "native",
        target,
        restart,
        resumeAt: stream?.resumeAt,
        failedSources: stream?.failedSources,
        source: {
          key: playbackKey(target.media, target.episode),
          url: "",
          playlist: playlist || undefined,
          dash: stream?.dash,
          hls: stream?.hls,
          captureProvider: stream?.provider ?? "vidsrc",
          streamVariants: stream?.variants,
          streamId: stream?.launchId,
          subtitleLabels: stream?.subtitleLabels,
        },
      });
    },
    switchProvider(
      source: Source,
      provider: WebProvider,
      position: number,
      failed = false,
    ) {
      const current = store.state;
      if (
        current.kind !== "native" ||
        current.source !== source ||
        source.captureProvider === provider
      )
        return;
      try {
        if (provider !== "cinezo")
          webProviderUrl(
            provider,
            current.target.media,
            current.target.episode,
            position,
          );
        transition({
          kind: "web",
          target: current.target,
          provider,
          recovery: {
            position,
            failedSources:
              failed && source.captureProvider
                ? [
                    ...new Set([
                      ...(current.failedSources ?? []),
                      source.captureProvider,
                    ]),
                  ]
                : current.failedSources,
          },
        });
      } catch (error) {
        ports.report(
          messageOf(error, "The selected provider could not be opened."),
        );
      }
    },
    reopenExpiredStream(source: Source, recovery: StreamRecovery) {
      const current = store.state;
      const provider = source.captureProvider;
      if (
        current.kind !== "native" ||
        current.source !== source ||
        (provider !== "vidy" && provider !== "vidlink")
      )
        return;
      transition({
        kind: "web",
        target: current.target,
        provider,
        recovery: {
          ...recovery,
          failedSources: current.failedSources,
        },
      });
    },
    openSourcePicker(
      target: PlayableTarget,
      provider: CaptureProvider,
      position: number,
      error: string,
      expected?: PlaybackState,
      failedSources = expected?.kind === "web"
        ? expected.recovery?.failedSources
        : undefined,
    ) {
      if (expected ? store.state !== expected : store.state.kind !== "idle")
        return;
      transition({
        kind: "source-picker",
        target,
        provider,
        position,
        error,
        failedSources: [...new Set([...(failedSources ?? []), provider])],
      });
    },
    chooseRecoverySource(
      expected: Extract<PlaybackState, { kind: "source-picker" }>,
      provider: CaptureProvider,
    ) {
      if (store.state !== expected) return;
      transition({
        kind: "web",
        target: expected.target,
        provider,
        recovery: {
          position: expected.position,
          failedSources: expected.failedSources,
        },
      });
    },
    requestPlay,
    chooseResume(restart: boolean) {
      const current = store.state;
      if (current.kind === "web-resume") {
        transition({
          kind: "web",
          target: current.target,
          provider: current.provider,
          restart,
        });
        return;
      }
      if (current.kind !== "resume") return;
      transition({
        kind: "native",
        target: current.target,
        source: current.source,
        provider: "native",
        restart,
      });
    },
    cancelPending,
    exit: cancelPending,
    openSource: (target: PlayableTarget) => readSource(target, true),
    startSource(source: Source, restart: boolean, expected: PlaybackState) {
      const current = store.state;
      if (current !== expected || current.kind !== "source-edit") return;
      if (
        source.key !== playbackKey(current.target.media, current.target.episode)
      )
        return;
      transition({
        kind: "native",
        provider: "native",
        target: current.target,
        source,
        restart,
      });
    },
    startNext(target: PlayableTarget, source: Source, restart: boolean) {
      if (store.state.kind !== "native") return;
      transition({
        kind: "native",
        provider: "native",
        target,
        source,
        restart,
      });
    },
    async completeSetup(provider: Provider, persist: () => Promise<boolean>) {
      const current = store.state;
      if (current.kind !== "setup" || setupSaving === generation) return;
      const operation = generation;
      const startedNavigation = navigation();
      setupSaving = operation;
      try {
        const saved = await persist();
        if (
          saved &&
          operation === generation &&
          startedNavigation === navigation()
        )
          await requestPlay(current.target, provider, true);
      } finally {
        if (setupSaving === operation) setupSaving = undefined;
      }
    },
  };
}
