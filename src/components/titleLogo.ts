import type { QueryClient } from "@tanstack/react-query";
import { titleLogoQuery } from "../features/catalog/queries";
import { image, type CatalogClient } from "../lib/tmdb";
import type { Media } from "../types";

const loaded = new Set<string>();
const failed = new Set<string>();

export function isTitleLogoReady(src?: string) {
  return !!src && loaded.has(src);
}
export function isTitleLogoFailed(src?: string) {
  return !!src && failed.has(src);
}
export function markTitleLogoReady(src: string) {
  loaded.add(src);
  failed.delete(src);
}
export function markTitleLogoFailed(src: string) {
  failed.add(src);
  loaded.delete(src);
}
export function preloadTitleLogo(src?: string) {
  if (!src || loaded.has(src) || failed.has(src)) return;
  const artwork = new Image();
  artwork.onload = () => markTitleLogoReady(src);
  artwork.onerror = () => markTitleLogoFailed(src);
  artwork.src = src;
}
/** Warm a card's logo lookup and image while it still holds focus. */
export async function prefetchTitleLogo(
  queryClient: QueryClient,
  client: CatalogClient,
  media: Media,
) {
  if (!client.live) return;
  try {
    const path =
      media.logo ||
      (await queryClient.fetchQuery(titleLogoQuery(client, media)));
    preloadTitleLogo(image(path));
  } catch {
    /* Optional artwork never blocks navigation. */
  }
}
