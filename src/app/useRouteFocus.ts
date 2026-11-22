import { useEffect } from "react";
import type { CatalogClient } from "../lib/tmdb";
import { focusById } from "../lib/remote";
import { restoreScroll, type ViewMemory } from "../lib/viewMemory";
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
        ? "details-back"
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
  sourceDialog,
  setup,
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
  sourceDialog: unknown;
  setup: unknown;
  exit: boolean;
  onboardingStarted: boolean;
  homeLoading: boolean;
  client: CatalogClient;
  viewMemory: ViewMemory;
}) {
  const focusState = useLatest({ client, viewMemory });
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
    focusState,
  ]);
}
