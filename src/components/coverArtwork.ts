import { image } from "../lib/tmdb";
import type { Media } from "../types";

const covers = new Map<string, HTMLImageElement>();

/** Warm the Details cover at its rendered size before opening the title. */
export function prefetchCover(media: Media) {
  const src = media.backdrop
    ? image(media.backdrop, "original")
    : image(media.poster);
  if (!src || covers.has(src)) return;
  const cover = new Image();
  covers.set(src, cover);
  cover.onload = () => {
    // Keep a small recent window; the browser owns the actual image cache.
    if (covers.size > 40) covers.delete(covers.keys().next().value!);
  };
  cover.onerror = () => covers.delete(src);
  cover.src = src;
}
