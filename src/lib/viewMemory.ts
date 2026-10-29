import type { Media } from "../types";
import type { CatalogClient, DiscoverSort, Genre } from "./tmdb";

export interface BrowseData {
  items: Media[];
  page: number;
  more: boolean;
}
export interface ViewMemory {
  client: CatalogClient;
  scroll?: { id: string; top: number; left: number }[];
  browse?: { genre?: number; sort: DiscoverSort; genres: Genre[] };
  browseResults?: { genre?: number; sort: DiscoverSort; data: BrowseData };
  search?: {
    query: string;
    symbols: boolean;
    keyboard: boolean;
    results: Media[];
    ready: boolean;
  };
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
