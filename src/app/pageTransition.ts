import { flushSync } from "react-dom";
import { restoreScroll } from "../lib/viewMemory";
import { mediaKey } from "../types";
import type { Route } from "./navigation";

type SharedRole = "backdrop" | "title";

const sharedRoles = ["backdrop", "title"] as const;
const backdropLoadWaitMs = 50;

// Only decorative artwork is copied. The route and its controls update immediately;
// CSS animates ordinary layers without capturing either page as a bitmap.
export function createPageTransition() {
  let cleanup: (() => void) | undefined;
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
  const backdropImage = (element: Element | null, page: Route["page"]) =>
    element?.querySelector<HTMLImageElement>(
      page === "home" ? ".hero-backdrop" : ".detail-backdrop",
    );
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
    return loadedImage(backdropImage(element, page)) ? element : null;
  };
  const finish = () => {
    cleanup?.();
    cleanup = undefined;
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
    const oldRoot = pageRoot(from.page);
    const sources = sharedKey
      ? sharedRoles.flatMap((role) => {
          const element = findShared(oldRoot, from.page, role, sharedKey);
          return onScreen(element)
            ? [
                {
                  role,
                  rect: element.getBoundingClientRect(),
                  clone: copyArtwork(element),
                },
              ]
            : [];
        })
      : [];
    flushSync(update);
    if (to.memory?.scroll) restoreScroll(to.memory.scroll);
    const root = pageRoot(to.page);
    if (!root) return;
    root.setAttribute("data-page-motion", "");
    const bounds = root.getBoundingClientRect();
    const overlay = document.createElement("div");
    overlay.className = "page-motion-overlay";
    overlay.setAttribute("aria-hidden", "true");
    overlay.setAttribute("inert", "");
    Object.assign(overlay.style, {
      left: `${bounds.left}px`,
      top: `${bounds.top}px`,
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
    });
    const hidden: HTMLElement[] = [];
    let completionTarget: HTMLElement = root;
    const place = (
      clone: HTMLElement,
      rect: DOMRect,
      from: DOMRect,
      to: DOMRect,
    ) => {
      Object.assign(clone.style, {
        position: "absolute",
        inset: "auto",
        left: "0",
        top: "0",
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        maxWidth: "none",
        margin: "0",
        transformOrigin: "0 0",
      });
      clone.style.setProperty(
        "--motion-from",
        `translate(${from.left - bounds.left}px, ${from.top - bounds.top}px) scale(${from.width / rect.width}, ${from.height / rect.height})`,
      );
      clone.style.setProperty(
        "--motion-to",
        `translate(${to.left - bounds.left}px, ${to.top - bounds.top}px) scale(${to.width / rect.width}, ${to.height / rect.height})`,
      );
    };
    const pendingBackdrop = sources.some(({ role }) => role === "backdrop")
      ? backdropImage(root, to.page)
      : undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopWaiting = () => {
      clearTimeout(timer);
      pendingBackdrop?.removeEventListener("load", start);
      pendingBackdrop?.removeEventListener("error", start);
    };
    const done = () => {
      stopWaiting();
      completionTarget.removeEventListener("animationend", onEnd);
      root.removeAttribute("data-page-motion");
      hidden.forEach((element) =>
        element.classList.remove("page-motion-hidden"),
      );
      overlay.remove();
      if (cleanup === done) cleanup = undefined;
    };
    const onEnd = (event: AnimationEvent) => {
      if (event.target === completionTarget) done();
    };
    const start = () => {
      stopWaiting();
      for (const source of sources) {
        const target = findShared(root, to.page, source.role, sharedKey!);
        if (!onScreen(target)) continue;
        const rect = target.getBoundingClientRect();
        const next = copyArtwork(target);
        place(source.clone, source.rect, source.rect, rect);
        place(next, rect, source.rect, rect);
        source.clone.classList.add("page-motion-art", "page-motion-old");
        next.classList.add("page-motion-art", "page-motion-new");
        source.clone.dataset.motionRole = next.dataset.motionRole = source.role;
        overlay.append(source.clone, next);
        completionTarget = next;
        // Opacity preserves layout and remote focus geometry.
        target.classList.add("page-motion-hidden");
        hidden.push(target);
      }
      completionTarget.addEventListener("animationend", onEnd);
      if (hidden.length) document.body.append(overlay);
      timer = setTimeout(done, 1000);
    };
    cleanup = done;
    // A cached image may still load asynchronously on the destination page.
    // Give it a short window to join the fade without delaying navigation.
    if (pendingBackdrop && !pendingBackdrop.complete) {
      pendingBackdrop.addEventListener("load", start);
      pendingBackdrop.addEventListener("error", start);
      timer = setTimeout(start, backdropLoadWaitMs);
    } else {
      start();
    }
  };
  return { run, finish };
}

function copyArtwork(element: HTMLElement): HTMLElement {
  const clone = element.cloneNode(true) as HTMLElement;
  // Clones must never appear in remote navigation, accessibility, or ID queries.
  for (const node of [clone, ...clone.querySelectorAll<HTMLElement>("*")]) {
    for (const attribute of ["id", "data-focus", "tabindex", "autofocus"])
      node.removeAttribute(attribute);
  }
  const style = getComputedStyle(element);
  for (const property of ["--artwork-rgb", "--surface-canvas"])
    clone.style.setProperty(property, style.getPropertyValue(property));
  return clone;
}
