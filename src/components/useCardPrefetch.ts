import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { catalogKeys, detailsQuery } from "../features/catalog/queries";
import { image, type CatalogClient } from "../lib/tmdb";
import type { Media } from "../types";
import { prefetchCover } from "./coverArtwork";
import { preloadTitleLogo } from "./titleLogo";
import { prefetchArtworkColor } from "./useArtworkColor";

export function useCardPrefetch(media: Media, client?: CatalogClient) {
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const focused = useRef(false);
  const hovered = useRef(false);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timer.current = undefined;
      focused.current = hovered.current = false;
    },
    [media, client, queryClient],
  );

  const warm = (title: Media) => {
    prefetchCover(title);
    preloadTitleLogo(image(title.logo));
    void prefetchArtworkColor(title.backdrop || title.poster);
  };
  const start = () => {
    warm(media);
    if (!client?.live || timer.current !== undefined) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void queryClient
        .fetchQuery({
          ...detailsQuery(client, media),
          queryFn: ({ signal }) =>
            client.details(media, { signal, silent: true }),
        })
        .then((details) => {
          queryClient.setQueryData(
            catalogKeys.logo(client, media),
            details.logo ?? null,
          );
          warm(details);
        })
        .catch(() => {
          // Speculative metadata must not interrupt a usable catalog.
        });
    }, 400);
  };
  const stop = () => {
    if (focused.current || hovered.current) return;
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  return {
    onFocus: () => {
      focused.current = true;
      start();
    },
    onBlur: () => {
      focused.current = false;
      stop();
    },
    onPointerEnter: () => {
      hovered.current = true;
      start();
    },
    onPointerLeave: () => {
      hovered.current = false;
      stop();
    },
  };
}
