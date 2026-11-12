import { loadToken, request } from "./transport";

export type CatalogSummary = {
  type: "movie" | "tv";
  id: number;
  title: string;
  year?: number;
  poster?: string;
  rating?: number;
};
export type CatalogSeason = {
  number: number;
  name: string;
  episodeCount: number;
};
export type EpisodeSummary = {
  season: number;
  number: number;
  title: string;
  airDate?: string;
  runtime?: number;
};
export type ProgressMark = { watched: boolean; updatedAt: number };
export type CatalogDetails = CatalogSummary & {
  overview?: string;
  genres?: string[];
  runtime?: number;
  seasons?: CatalogSeason[];
  following?: boolean;
  progress: Record<string, ProgressMark>;
};

export function catalogMessage(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  if (status === 409) return "Set up the catalog token in TV Settings.";
  if (status && status >= 500) return "The catalog is unavailable right now.";
  return error instanceof Error
    ? error.message
    : "The catalog is unavailable right now.";
}

export async function trendingCatalog(): Promise<CatalogSummary[]> {
  const data = await request("/api/catalog/trending", undefined, loadToken());
  return (data.results ?? []) as CatalogSummary[];
}

export async function searchCatalog(query: string): Promise<CatalogSummary[]> {
  const data = await request(
    `/api/catalog/search?q=${encodeURIComponent(query)}`,
    undefined,
    loadToken(),
  );
  return (data.results ?? []) as CatalogSummary[];
}

export async function titleDetails(
  type: "movie" | "tv",
  id: number,
): Promise<CatalogDetails> {
  const data = await request(
    `/api/catalog/title?type=${type}&id=${id}`,
    undefined,
    loadToken(),
  );
  return {
    ...(data.summary as CatalogSummary),
    following: data.following === true,
    overview: data.overview ?? undefined,
    genres: (data.genres ?? []) as string[],
    runtime: data.runtime ?? undefined,
    seasons: (data.seasons ?? []) as CatalogSeason[],
    progress: (data.progress ?? {}) as Record<string, ProgressMark>,
  };
}

export async function seasonEpisodes(
  type: "movie" | "tv",
  id: number,
  season: number,
): Promise<EpisodeSummary[]> {
  const data = await request(
    `/api/catalog/season?type=${type}&id=${id}&season=${season}`,
    undefined,
    loadToken(),
  );
  return (data.episodes ?? []) as EpisodeSummary[];
}

export type LibraryTitle = CatalogSummary & {
  key?: string;
  season?: number;
  episode?: number;
  seconds?: number;
  duration?: number;
  provider?: "vidsrc" | "cinezo" | "vidlink" | "vidy";
  positionKnown?: boolean;
};
export async function libraryCatalog(): Promise<{
  saved: LibraryTitle[];
  continuing: LibraryTitle[];
}> {
  return (await request("/api/catalog/library", undefined, loadToken())) as {
    saved: LibraryTitle[];
    continuing: LibraryTitle[];
  };
}
