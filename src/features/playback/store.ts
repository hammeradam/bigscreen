import { createStore } from "@tanstack/react-store";
import { playbackKey, type Preferences, type Source } from "../../types";
import { validateMediaUrl } from "../../lib/media";
import { vidsrcUrl } from "../../lib/providers";
import { providerCapabilities } from "./capabilities";
import type { PlayableTarget, PlaybackState } from "./session";
type Provider = Preferences["playbackProvider"];
export type PlaybackPorts = {
  source: (key: string) => Promise<Source | undefined>;
  preferences: () => Preferences;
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
  const readSource = async (target: PlayableTarget, edit: boolean) => {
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
      } else {
        transition({
          kind: "native",
          provider: "native",
          target,
          source,
          restart: ports.restart(target),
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
  ) => {
    if (!prepared && ports.preferences().playbackSetupComplete === false) {
      transition({ kind: "setup", target });
    } else if (providerCapabilities[provider].requiresSource) {
      await readSource(target, false);
    } else if (provider !== "native") {
      try {
        if (provider === "vidsrc") vidsrcUrl(target.media, target.episode);
        transition({ kind: "web", provider, target });
      } catch (error) {
        cancelPending();
        ports.report(
          error instanceof Error
            ? error.message
            : "The external player could not be opened.",
        );
      }
    }
  };
  return {
    store,
    requestPlay,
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
