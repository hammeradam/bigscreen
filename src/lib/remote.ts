export type Direction = "left" | "right" | "up" | "down";
export interface Box {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}
// Prefer an overlapping row/column, then the nearest control in the requested half-plane.
export function nextFocus(
  current: Box,
  candidates: Box[],
  direction: Direction,
): string | undefined {
  const horizontal = direction === "left" || direction === "right";
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  const cx = (current.left + current.right) / 2,
    cy = (current.top + current.bottom) / 2;
  let winner: string | undefined,
    best = Infinity;
  for (const candidate of candidates) {
    if (candidate.id === current.id) continue;
    const x = (candidate.left + candidate.right) / 2,
      y = (candidate.top + candidate.bottom) / 2;
    const primary = (horizontal ? x - cx : y - cy) * sign;
    if (primary <= 1) continue;
    const cross = horizontal ? Math.abs(y - cy) : Math.abs(x - cx);
    const overlap = horizontal
      ? candidate.bottom > current.top && candidate.top < current.bottom
      : candidate.right > current.left && candidate.left < current.right;
    const score = primary + cross * 2 + (overlap ? 0 : 10000);
    if (score < best) {
      winner = candidate.id;
      best = score;
    }
  }
  return winner;
}
export function focusScope(): ParentNode {
  return document.querySelector<HTMLElement>("[data-focus-scope]") || document;
}
export function focusableElements(scope: ParentNode = focusScope()) {
  return Array.from(scope.querySelectorAll<HTMLElement>("[data-focus]")).filter(
    (el) =>
      !el.matches(":disabled") &&
      el.offsetWidth &&
      el.offsetHeight &&
      getComputedStyle(el).visibility !== "hidden",
  );
}
export function focusById(id?: string, options?: FocusOptions) {
  const scope = focusScope();
  const elements = focusableElements(scope);
  const target = elements.find((el) => el.dataset.focus === id);
  if (target) {
    target.focus(options);
    return;
  }
  // A control that exists but is currently disabled/hidden must not steal
  // focus from a deliberate selection; only an absent target falls back.
  if (
    id &&
    Array.from(scope.querySelectorAll<HTMLElement>("[data-focus]")).some(
      (el) => el.dataset.focus === id,
    )
  )
    return;
  elements[0]?.focus(options);
}
export function moveFocus(direction: Direction) {
  const modal = document.querySelector<HTMLElement>("[data-focus-scope]");
  const scope: ParentNode = modal || document;
  const elements = focusableElements(scope);
  const active = document.activeElement as HTMLElement;
  const current = elements.find((el) => el === active);
  if (!current) {
    elements[0]?.focus();
    return;
  }
  // The fixed header is visually near scrolled content, but belongs after
  // the top of that content in the remote's upward navigation order.
  let scrolledViewport: HTMLElement | undefined;
  if (direction === "up" && !modal && !current.closest(".topbar")) {
    for (
      let parent = current.parentElement;
      parent;
      parent = parent.parentElement
    ) {
      if (
        parent.scrollTop > 1 &&
        /^(auto|scroll)$/.test(getComputedStyle(parent).overflowY)
      ) {
        scrolledViewport = parent;
        break;
      }
    }
  }
  const candidates = scrolledViewport
    ? elements.filter((el) => !el.closest(".topbar"))
    : elements;
  const boxes = candidates.map((el) => ({
    id: el.dataset.focus!,
    ...rect(el),
  }));
  const next = nextFocus(
    boxes.find((box) => box.id === current.dataset.focus)!,
    boxes,
    direction,
  );
  const target = elements.find((el) => el.dataset.focus === next);
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "auto",
    });
  } else if (scrolledViewport) {
    // A first control can still be below a non-focusable heading. Reveal it
    // without transferring focus; the following Up may enter the header.
    scrolledViewport.scrollTop = 0;
  }
}
function rect(el: HTMLElement) {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top, bottom };
}
export interface NativeAppControl {}
interface TizenAPI {
  ApplicationControl?: new (
    operation: string,
    uri: string,
    mime: null,
    category: null,
    data: null,
    mode: string,
  ) => NativeAppControl;
  tvinputdevice?: { registerKey: (name: string) => void };
  application?: {
    getCurrentApplication: () => { exit: () => void };
    launchAppControl?: (
      control: NativeAppControl,
      id: string,
      success: () => void,
      error: (error: { message?: string }) => void,
      reply?: { onsuccess: () => void; onfailure: () => void },
    ) => void;
  };
}
declare global {
  interface Window {
    tizen?: TizenAPI;
  }
}
export function registerRemote() {
  for (const key of [
    "MediaPlayPause",
    "MediaPlay",
    "MediaPause",
    "MediaStop",
    "MediaRewind",
    "MediaFastForward",
  ]) {
    try {
      window.tizen?.tvinputdevice?.registerKey(key);
    } catch {
      /* Some remote models do not expose every media key. */
    }
  }
}
