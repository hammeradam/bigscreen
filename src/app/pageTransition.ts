import { flushSync } from "react-dom";
import { restoreScroll } from "../lib/viewMemory";
import { mediaKey } from "../types";
import type { Route } from "./navigation";

type SharedRole = "backdrop" | "title";

const sharedClasses: Record<SharedRole, string> = {
  backdrop: "vt-shared-backdrop",
  title: "vt-shared-title",
};
const sharedRoles = ["backdrop", "title"] as const;

// Snapshots belong to the browser: no outgoing React tree or duplicate controls.
// Unsupported TV engines keep the existing immediate navigation path.
export function createPageTransition() {
  let pending: (() => void) | undefined;
  let active: ViewTransition | undefined;
  const clearShared = () => {
    document
      .querySelectorAll(".vt-shared-backdrop, .vt-shared-title")
      .forEach((element) => {
        element.classList.remove("vt-shared-backdrop", "vt-shared-title");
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
  const loadedImage = (
    element: Element | null | undefined,
  ): element is HTMLImageElement =>
    element instanceof HTMLImageElement &&
    element.complete &&
    element.naturalWidth > 0;
  const findShared = (
    root: HTMLElement | null,
    page: Route["page"],
    role: SharedRole,
    key: string,
  ) => {
    if (!root) return null;
    if (role === "title") {
      const logo = root.querySelector(".spotlight-logo[data-ready]");
      return logo?.getAttribute("data-media") === key ? logo : null;
    }
    const element =
      page === "home"
        ? root.querySelector(".hero-visual")
        : root.querySelector(".detail-background");
    if (!element || element.getAttribute("data-media") !== key) return null;
    const image =
      page === "home"
        ? element.querySelector(".hero-backdrop")
        : element.querySelector(".detail-backdrop");
    return loadedImage(image) ? element : null;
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
    const marked: Partial<Record<SharedRole, Element>> = {};
    if (sharedKey) {
      const oldRoot = pageRoot(from.page);
      for (const role of sharedRoles) {
        const oldElement = findShared(oldRoot, from.page, role, sharedKey);
        if (!oldElement || !onScreen(oldElement)) continue;
        oldElement.classList.add(sharedClasses[role]);
        marked[role] = oldElement;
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
      if (!sharedKey) return;
      const newRoot = pageRoot(to.page);
      for (const role of sharedRoles) {
        const oldElement = marked[role];
        if (!oldElement) continue;
        const newElement = findShared(newRoot, to.page, role, sharedKey);
        if (newElement && onScreen(newElement)) {
          newElement.classList.add(sharedClasses[role]);
        } else {
          oldElement.classList.remove(sharedClasses[role]);
        }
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
