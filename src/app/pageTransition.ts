import { flushSync } from "react-dom";
import { restoreScroll } from "../lib/viewMemory";
import { mediaKey } from "../types";
import type { Route } from "./navigation";

// Snapshots belong to the browser: no outgoing React tree or duplicate controls.
// Unsupported TV engines keep the existing immediate navigation path.
export function createPageTransition() {
  let pending: (() => void) | undefined;
  let active: ViewTransition | undefined;
  const clearShared = () => {
    document.querySelectorAll(".vt-shared-title").forEach((element) => {
      element.classList.remove("vt-shared-title");
    });
  };
  const onScreen = (element: Element | null): element is HTMLElement => {
    if (!(element instanceof HTMLElement)) return false;
    if (getComputedStyle(element).visibility === "hidden") return false;
    const rect = element.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth
    );
  };
  const pageRoot = (page: Route["page"]) =>
    document.querySelector<HTMLElement>(
      page === "home" ? ".home-page" : ".details-page",
    );
  const findSharedTitle = (root: HTMLElement | null, key: string) => {
    const element = root?.querySelector(".spotlight-logo[data-ready]");
    return element?.getAttribute("data-media") === key ? element : null;
  };
  const finish = () => {
    active?.skipTransition();
    active = undefined;
    pending?.();
    clearShared();
  };
  const run = (
    from: Route,
    to: Route,
    update: () => void,
    enabled: boolean,
    homeMediaKey?: string,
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
    const detailsRoute =
      from.page === "details" ? from : to.page === "details" ? to : undefined;
    const key = detailsRoute ? mediaKey(detailsRoute.media) : undefined;
    const homeScroll =
      to.page === "home"
        ? to.memory?.scroll?.find((entry) => entry.id.includes("home-page"))
        : undefined;
    const sharedKey =
      key && homeMediaKey === key && !(homeScroll && homeScroll.top !== 0)
        ? key
        : undefined;
    let oldTitle: Element | null = null;
    if (sharedKey) {
      const oldElement = findSharedTitle(pageRoot(from.page), sharedKey);
      if (oldElement && onScreen(oldElement)) {
        oldElement.classList.add("vt-shared-title");
        oldTitle = oldElement;
      }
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
      if (!sharedKey || !oldTitle) return;
      const newTitle = findSharedTitle(pageRoot(to.page), sharedKey);
      if (newTitle && onScreen(newTitle)) {
        newTitle.classList.add("vt-shared-title");
      } else {
        oldTitle.classList.remove("vt-shared-title");
      }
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
          if (active !== transition) return;
          active = undefined;
          clearShared();
        });
    } catch {
      commit();
      clearShared();
    }
  };
  return { run, finish };
}
