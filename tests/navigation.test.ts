import { createStore } from "@tanstack/react-store";
import { describe, expect, it, vi } from "vitest";
import {
  createNavigationStore,
  type NavigationPorts,
  type Route,
} from "../src/app/navigation";
import type { CatalogClient } from "../src/lib/tmdb";
import type { ViewMemory } from "../src/lib/viewMemory";

const client = {} as CatalogClient;
function fixture(
  initial: Route[] = [{ page: "home" }],
  overrides: Partial<NavigationPorts> = {},
) {
  const calls = { cancel: 0, reset: 0 };
  let playbackActive = false;
  let live = true;
  let keyboard = false;
  const ports: NavigationPorts = {
    playbackActive: () => playbackActive,
    cancelPlayback: () => {
      calls.cancel++;
    },
    resetCatalog: () => {
      calls.reset++;
    },
    clientLive: () => live,
    currentMemory: (route) => route.memory ?? { client },
    captureScroll: () => [{ id: "home", top: 40, left: 0 }],
    rememberFocus: () => "hero-details",
    closeKeyboard: () => {
      if (!keyboard) return false;
      keyboard = false;
      return true;
    },
    ...overrides,
  };
  const navigation = createNavigationStore(initial, () => ports);
  return {
    navigation,
    calls,
    setPlaybackActive: (value: boolean) => {
      playbackActive = value;
    },
    setLive: (value: boolean) => {
      live = value;
    },
    setKeyboard: (value: boolean) => {
      keyboard = value;
    },
  };
}
describe("navigation store", () => {
  it("captures the current focus, scroll and memory when navigating", () => {
    const { navigation, calls } = fixture();
    navigation.navigate({
      page: "details",
      media: { id: 1, type: "movie" } as never,
    });
    const state = navigation.store.state;
    expect(state.history).toHaveLength(2);
    expect(state.history[0].focus).toBe("hero-details");
    expect(state.history[0].memory?.scroll).toEqual([
      { id: "home", top: 40, left: 0 },
    ]);
    expect(state.generation).toBe(1);
    expect(calls.cancel).toBe(1);
  });
  it("pops Back and increments the navigation generation", () => {
    const { navigation } = fixture([
      { page: "home" },
      { page: "details", media: { id: 1, type: "movie" } as never },
    ]);
    navigation.back();
    expect(navigation.store.state.history).toEqual([{ page: "home" }]);
    expect(navigation.store.state.generation).toBe(1);
  });
  it("turns Back at Home into an exit prompt and closes it on the next Back", () => {
    const { navigation } = fixture();
    navigation.back();
    expect(navigation.store.state.exit).toBe(true);
    navigation.back();
    expect(navigation.store.state.exit).toBe(false);
    expect(navigation.store.state.history).toEqual([{ page: "home" }]);
  });
  it("consumes Back during playback without navigating again", () => {
    const { navigation, setPlaybackActive, calls } = fixture([
      { page: "home" },
      { page: "details", media: { id: 1, type: "movie" } as never },
    ]);
    setPlaybackActive(true);
    navigation.back();
    expect(calls.cancel).toBe(1);
    expect(navigation.store.state.history).toHaveLength(2);
    expect(navigation.store.state.exit).toBe(false);
  });
  it("closes onboarding before leaving its route", () => {
    const { navigation, setLive } = fixture();
    setLive(false);
    navigation.setOnboardingStarted(true);
    navigation.back();
    expect(navigation.store.state.onboardingStarted).toBe(false);
    expect(navigation.store.state.history).toEqual([{ page: "home" }]);
  });
  it("closes the on-screen keyboard before leaving Search", () => {
    const { navigation, setKeyboard } = fixture([{ page: "search" }]);
    setKeyboard(true);
    navigation.back();
    expect(navigation.store.state.history).toEqual([{ page: "search" }]);
  });
  it("resets tab history and catalog work through one action", () => {
    const { navigation, calls } = fixture([
      { page: "home" },
      { page: "details", media: { id: 1, type: "movie" } as never },
    ]);
    navigation.selectTab("movies");
    expect(navigation.store.state.history).toEqual([{ page: "movies" }]);
    expect(navigation.store.state.tabRevision).toBe(1);
    expect(navigation.store.state.generation).toBe(1);
    expect(calls.cancel).toBe(1);
    expect(calls.reset).toBe(1);
  });
  it("remembers the selected season through navigation and Back", () => {
    const { navigation } = fixture([
      { page: "home" },
      { page: "details", media: { id: 1, type: "tv" } as never },
    ]);
    navigation.rememberDetails(2);
    expect(navigation.store.state.history[1].memory?.details?.season).toBe(2);
    navigation.navigate({
      page: "details",
      media: { id: 2, type: "movie" } as never,
    });
    navigation.back();
    expect(navigation.store.state.history[1].memory?.details?.season).toBe(2);
  });
  it("does not notify navigation subscribers for playback state changes", () => {
    const { navigation } = fixture();
    const listener = vi.fn();
    const subscription = navigation.store.subscribe(listener);
    const playback = createStore({ kind: "idle" });
    playback.setState(() => ({ kind: "preparing" }));
    expect(listener).not.toHaveBeenCalled();
    navigation.navigate({ page: "movies" });
    expect(listener).toHaveBeenCalledTimes(1);
    subscription.unsubscribe();
  });
  it("keeps route memory data-free", () => {
    const { navigation } = fixture([
      { page: "home" },
      { page: "details", media: { id: 1, type: "tv" } as never },
    ]);
    navigation.rememberDetails(3);
    const memory: ViewMemory = navigation.store.state.history[1].memory!;
    expect(Object.keys(memory).sort()).toEqual(["client", "details"]);
  });
});
