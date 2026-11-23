import {
  catalogResultsSchema,
  catalogDetailsSchema,
  catalogEpisodesSchema,
  libraryCatalogSchema,
} from "./catalogSchemas";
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
  return catalogResultsSchema.parse(data).results;
}

export async function searchCatalog(query: string): Promise<CatalogSummary[]> {
  const data = await request(
    `/api/catalog/search?q=${encodeURIComponent(query)}`,
    undefined,
    loadToken(),
  );
  return catalogResultsSchema.parse(data).results;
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
  const decoded = catalogDetailsSchema.parse(data);
  return {
    ...decoded.summary,
    overview: decoded.overview,
    genres: decoded.genres,
    runtime: decoded.runtime,
    seasons: decoded.seasons,
    following: decoded.following,
    progress: decoded.progress,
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
  return catalogEpisodesSchema.parse(data).episodes;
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
  return libraryCatalogSchema.parse(
    await request("/api/catalog/library", undefined, loadToken()),
  );
}
