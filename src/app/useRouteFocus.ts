import { useEffect, useRef } from "react";
import type { CatalogClient } from "../lib/tmdb";
import { focusableElements, focusById } from "../lib/remote";
import {
  captureScroll,
  restoreScroll,
  type ViewMemory,
} from "../lib/viewMemory";
import { isDirectHost } from "../platform/runtime";
import type { Route } from "./navigation";
import { useLatest } from "./useLatest";
const homeFocus = () =>
  ["hero-details", "home-empty-refresh", "catalog-retry"].find((id) =>
    document.querySelector(`[data-focus="${id}"]`),
  ) ?? "nav-home";
const initialFocus = (route: Route) => {
  if (
    route.page === "list" &&
    route.focus?.startsWith("saved-") &&
    !document.querySelector(`[data-focus="${route.focus}"]`)
  ) {
    // A title can be unsaved in details while its card remains in route memory.
    return document.querySelector('[data-focus="empty-browse"]')
      ? "empty-browse"
      : `list-filter-${route.memory?.list?.type ?? "all"}`;
  }
  return (
    route.focus ||
    (route.page === "details"
      ? route.media.type === "tv"
        ? "details-episodes"
        : "details-play"
      : route.page === "search"
        ? "key-A"
        : route.page === "settings"
          ? isDirectHost()
            ? "phone-connect"
            : "settings-token"
          : route.page === "home"
            ? homeFocus()
            : `nav-${route.page}`)
  );
};
export function useRouteFocus({
  route,
  ready,
  playback,
  embedded,
  playbackDialogOpen,
  exit,
  onboardingStarted,
  homeLoading,
  client,
  viewMemory,
}: {
  route: Route;
  ready: boolean;
  playback?: { provider: string };
  embedded: unknown;
  playbackDialogOpen: boolean;
  exit: boolean;
  onboardingStarted: boolean;
  homeLoading: boolean;
  client: CatalogClient;
  viewMemory: ViewMemory;
}) {
  const focusState = useLatest({ client, viewMemory });
  const playbackOrigin = useRef<{
    route: Route;
    client: CatalogClient;
    focus: string;
    scroll: ReturnType<typeof captureScroll>;
  }>();
  useEffect(() => {
    const { client: focusClient, viewMemory: focusMemory } = focusState.current;
    if (!ready || playbackDialogOpen || exit) return;
    const focusedAtSchedule = document.activeElement;
    let userSelected = false;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        target !== focusedAtSchedule &&
        target instanceof HTMLElement &&
        target.dataset.focus
      )
        userSelected = true;
    };
    const onInteraction = () => {
      userSelected = true;
    };
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("pointerdown", onInteraction, true);
    document.addEventListener("keydown", onInteraction, true);
    const removeListeners = () => {
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("pointerdown", onInteraction, true);
      document.removeEventListener("keydown", onInteraction, true);
    };
    const timer = setTimeout(() => {
      removeListeners();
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
      else if (playback) {
        if (document.querySelector("[data-focus-scope]")) return;
        focusById(
          playback.provider === "cinezo"
            ? externalFocus("external-enter")
            : "player-toggle",
        );
      } else {
        if (document.querySelector("[data-focus-scope]")) return;
        const origin = playbackOrigin.current;
        if (!homeLoading) playbackOrigin.current = undefined;
        // A user may already have moved into the newly mounted page while
        // initial focus was waiting. Keep that deliberate selection even if
        // the selected control has temporarily lost focus while it was busy.
        const active = document.activeElement;
        if (
          userSelected ||
          (active !== focusedAtSchedule &&
            active instanceof HTMLElement &&
            active.dataset.focus &&
            active.dataset.focus !== origin?.focus)
        )
          return;
        if (
          !homeLoading &&
          origin?.route === route &&
          origin.client === focusClient
        ) {
          const target = focusableElements().find(
            (element) => element.dataset.focus === origin.focus,
          );
          if (target) {
            target.focus({ preventScroll: true });
            restoreScroll(origin.scroll);
            return;
          }
        }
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
    return () => {
      clearTimeout(timer);
      removeListeners();
    };
  }, [
    route,
    ready,
    playback,
    embedded,
    playbackDialogOpen,
    exit,
    onboardingStarted,
    homeLoading,
    focusState,
  ]);
  return () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.dataset.focus) {
      playbackOrigin.current = {
        route,
        client,
        focus: active.dataset.focus,
        scroll: captureScroll(),
      };
    }
  };
}
