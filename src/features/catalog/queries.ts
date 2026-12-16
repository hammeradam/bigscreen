import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { CatalogClient, type DiscoverOptions } from "../../lib/tmdb";
import type { Media, MediaType } from "../../types";
const prefix = (client: CatalogClient) =>
  ["catalog", client.scope, client.language] as const;
export const catalogKeys = {
  root: ["catalog"] as const,
  home: (client: CatalogClient) => [...prefix(client), "home"] as const,
  search: (client: CatalogClient, query: string) =>
    [...prefix(client), "search", query] as const,
  genres: (client: CatalogClient, type: MediaType) =>
    [...prefix(client), "genres", type] as const,
  details: (client: CatalogClient, media: Media) =>
    [...prefix(client), "details", media.type, media.id] as const,
  logo: (client: CatalogClient, media: Media) =>
    [...prefix(client), "logo", media.type, media.id] as const,
  collection: (client: CatalogClient, id: number) =>
    [...prefix(client), "collection", id] as const,
  season: (client: CatalogClient, media: Media, season: number) =>
    [...prefix(client), "season", media.id, season] as const,
  browse: (client: CatalogClient, type: MediaType, options: DiscoverOptions) =>
    [
      ...prefix(client),
      "browse",
      type,
      options.genre ?? null,
      options.sort ?? "popular",
    ] as const,
};
export function isCatalogTabQuery(query: { queryKey: readonly unknown[] }) {
  return (
    query.queryKey[0] === "catalog" &&
    ["browse", "search"].includes(String(query.queryKey[3]))
  );
}
export const homeQuery = (client: CatalogClient) =>
  queryOptions({
    queryKey: catalogKeys.home(client),
    queryFn: ({ signal }) => client.home({ signal }),
  });
export const searchQuery = (client: CatalogClient, query: string) =>
  queryOptions({
    gcTime: Infinity,
    queryKey: catalogKeys.search(client, query),
    queryFn: ({ signal }) => client.search(query, { signal }),
  });
export const genresQuery = (client: CatalogClient, type: MediaType) =>
  queryOptions({
    queryKey: catalogKeys.genres(client, type),
    queryFn: ({ signal }) => client.genres(type, { signal }),
  });
export const detailsQuery = (client: CatalogClient, media: Media) =>
  queryOptions({
    queryKey: catalogKeys.details(client, media),
    queryFn: ({ signal }) => client.details(media, { signal }),
  });
export const collectionQuery = (client: CatalogClient, id: number) =>
  queryOptions({
    queryKey: catalogKeys.collection(client, id),
    queryFn: ({ signal }) => client.collection(id, { signal }),
  });
export const titleLogoQuery = (client: CatalogClient, media: Media) =>
  queryOptions({
    queryKey: catalogKeys.logo(client, media),
    queryFn: ({ signal }) => client.titleLogo(media.type, media.id, signal),
    enabled: client.live && !media.logo,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
export const seasonQuery = (
  client: CatalogClient,
  media: Media,
  season: number,
) =>
  queryOptions({
    queryKey: catalogKeys.season(client, media, season),
    queryFn: ({ signal }) => client.episodes(media, season, { signal }),
  });
export const browseQuery = (
  client: CatalogClient,
  type: MediaType,
  options: DiscoverOptions,
) =>
  infiniteQueryOptions({
    queryKey: catalogKeys.browse(client, type, options),
    queryFn: ({ pageParam, signal }) =>
      client.discover(type, pageParam, options, { signal }),
    initialPageParam: 1,
    getNextPageParam: (last, _pages, page) =>
      last.more ? page + 1 : undefined,
    gcTime: Infinity,
    refetchOnMount: false,
  });
