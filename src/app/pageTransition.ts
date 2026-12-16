import { flushSync } from "react-dom";
import { restoreScroll } from "../lib/viewMemory";
import type { Route } from "./navigation";

// Snapshots belong to the browser: no outgoing React tree or duplicate controls.
// Unsupported TV engines keep the existing immediate navigation path.
export function createPageTransition() {
  let pending: (() => void) | undefined;
  let active: ViewTransition | undefined;
  const finish = () => {
    active?.skipTransition();
    active = undefined;
    pending?.();
  };
  const run = (
    from: Route,
    to: Route,
    update: () => void,
    enabled: boolean,
  ) => {
    finish();
    const pair =
      (from.page === "home" && to.page === "details") ||
      (from.page === "details" && to.page === "home");
    if (
      !enabled ||
      !pair ||
      typeof document.startViewTransition !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      update();
      return;
    }
    // A second remote command can arrive before the browser invokes update.
    // Drain that update first, exactly once, so Back sees the real history.
    const commit = () => {
      if (pending !== commit) return;
      pending = undefined;
      flushSync(update);
      // Capture the remembered viewport, not a freshly mounted page at zero.
      // useRouteFocus remains responsible for focus and final restoration.
      if (to.memory?.scroll) restoreScroll(to.memory.scroll);
    };
    pending = commit;
    try {
      const transition = document.startViewTransition(commit);
      active = transition;
      // A hidden document or interrupted capture can reject ready. Navigation
      // still completes; neither promise failure should become an app error.
      void transition.ready.catch(() => {});
      void transition.finished
        .catch(() => {})
        .then(() => {
          if (active === transition) active = undefined;
        });
    } catch {
      commit();
    }
  };
  return { run, finish };
}
