import type { CatalogClient, DiscoverSort } from "./tmdb";

export interface ViewMemory {
  client: CatalogClient;
  scroll?: { id: string; top: number; left: number }[];
  browse?: { genre?: number; sort: DiscoverSort };
  search?: {
    query: string;
    symbols: boolean;
    keyboard: boolean;
  };
  list?: { type: "all" | "movie" | "tv" };
  details?: { season?: number };
}
const scrollContainers =
  ".scroll-page, .shelf-track, .search-results, .filter-row, .season-switch, .episode-track";
function containerId(element: HTMLElement) {
  return (
    element.dataset.scrollId ||
    element.getAttribute("aria-labelledby") ||
    element.className
  );
}
export function captureScroll(): NonNullable<ViewMemory["scroll"]> {
  return Array.from(
    document.querySelectorAll<HTMLElement>(scrollContainers),
    (element) => ({
      id: containerId(element),
      top: element.scrollTop,
      left: element.scrollLeft,
    }),
  );
}
export function restoreScroll(positions: NonNullable<ViewMemory["scroll"]>) {
  document
    .querySelectorAll<HTMLElement>(scrollContainers)
    .forEach((element) => {
      const position = positions.find(
        (saved) => saved.id === containerId(element),
      );
      if (position) {
        element.scrollTop = position.top;
        element.scrollLeft = position.left;
      }
    });
  const currentIds = Array.from(
    document.querySelectorAll<HTMLElement>(scrollContainers),
    containerId,
  );
  if (
    currentIds.join("|") !== positions.map((position) => position.id).join("|")
  ) {
    // A newly inserted shelf can move the remembered card outside the viewport.
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.dataset.focus) {
      focused.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
}
