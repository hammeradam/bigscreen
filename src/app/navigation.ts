import { createStore } from "@tanstack/react-store";
import type { Media } from "../types";
import type { ViewMemory } from "../lib/viewMemory";

export type Route = (
  | {
      page: "home" | "movies" | "tv" | "list" | "search" | "settings";
      focus?: string;
    }
  | { page: "details"; media: Media; focus?: string; initialSeason?: number }
) & { memory?: ViewMemory };
export type NavigationState = {
  history: Route[];
  exit: boolean;
  onboardingStarted: boolean;
  tabRevision: number;
  generation: number;
};
export type NavigationPorts = {
  finishTransition?: () => void;
  transition?: (from: Route, to: Route, update: () => void) => void;
  playbackActive: () => boolean;
  cancelPlayback: () => void;
  resetCatalog: () => void;
  clientLive: () => boolean;
  currentMemory: (route: Route) => ViewMemory;
  captureScroll: () => NonNullable<ViewMemory["scroll"]>;
  rememberFocus: () => string | undefined;
  closeKeyboard: () => boolean;
};
export type NavigationStore = ReturnType<typeof createNavigationStore>;
export function createNavigationStore(
  initial: Route[],
  ports: () => NavigationPorts,
) {
  const store = createStore<NavigationState>({
    history: initial,
    exit: false,
    onboardingStarted: false,
    tabRevision: 0,
    generation: 0,
  });
  const route = () => {
    const history = store.state.history;
    return history[history.length - 1];
  };
  const bump = (patch: Partial<NavigationState>) => {
    const update = () =>
      store.setState((state) => ({
        ...state,
        ...patch,
        generation: state.generation + 1,
      }));
    const next = patch.history?.[patch.history.length - 1];
    if (next && ports().transition) ports().transition!(route(), next, update);
    else update();
  };
  const navigate = (next: Route) => {
    ports().finishTransition?.();
    const current = ports();
    current.cancelPlayback();
    const currentRoute = route();
    const memory = current.currentMemory(currentRoute);
    memory.scroll = current.captureScroll();
    const previous = {
      ...currentRoute,
      focus: current.rememberFocus(),
      memory,
    };
    bump({
      history: [...store.state.history.slice(0, -1), previous, next],
    });
  };
  const back = () => {
    ports().finishTransition?.();
    const current = ports();
    const playing = current.playbackActive();
    current.cancelPlayback();
    const state = store.state;
    if (playing) {
      bump({});
      return;
    }
    if (state.exit) {
      bump({ exit: false });
      return;
    }
    if (!current.clientLive() && state.onboardingStarted) {
      bump({ onboardingStarted: false });
      return;
    }
    if (route().page === "search" && current.closeKeyboard()) {
      bump({});
      return;
    }
    if (state.history.length > 1) {
      bump({ history: state.history.slice(0, -1) });
      return;
    }
    if (route().page !== "home") {
      bump({ history: [{ page: "home" }] });
      return;
    }
    bump({ exit: true });
  };
  const selectTab = (page: Route["page"]) => {
    if (page === "details") return;
    ports().finishTransition?.();
    const current = ports();
    current.cancelPlayback();
    current.resetCatalog();
    bump({ history: [{ page }], tabRevision: store.state.tabRevision + 1 });
  };
  const rememberDetails = (season: number) => {
    const current = route();
    const memory = current.memory ?? ports().currentMemory(current);
    if (memory.details?.season === season) return;
    // Route memory is transient UI state. Mutating it avoids a route-identity
    // change that would re-run the screen's delayed initial-focus effect.
    memory.details = { season };
    current.memory = memory;
  };
  return {
    store,
    route,
    navigate,
    back,
    selectTab,
    rememberDetails,
    setOnboardingStarted: (value: boolean) =>
      store.setState((state) => ({ ...state, onboardingStarted: value })),
    clearExit: () => store.setState((state) => ({ ...state, exit: false })),
  };
}
