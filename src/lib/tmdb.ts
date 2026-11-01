import { CatalogError, announceFailure } from "./catalogRecovery";
import type { Media, MediaType, Episode, Preferences } from "../types";
import { storage } from "./storage";
const base = "https://api.themoviedb.org/3";
export const image = (path?: string | null, size = "w500") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;
import {
  catalogMediaSchema,
  catalogPageSchema,
  catalogDiscoverSchema,
  catalogGenresSchema,
  catalogDetailsSchema,
  catalogSeasonSchema,
  type CatalogMedia,
} from "../data/schemas";
const genres: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
  10759: "Action & Adventure",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
};
export function normalize(input: unknown, type?: MediaType): Media {
  return normalizeDecoded(catalogMediaSchema.parse(input), type);
}
function normalizeDecoded(raw: CatalogMedia, type?: MediaType): Media {
  return {
    id: raw.id,
    type: type || (raw.media_type === "tv" ? "tv" : "movie"),
    title: raw.title || raw.name || "",
    overview: raw.overview || "",
    year: (raw.release_date || raw.first_air_date || "").slice(0, 4),
    poster: raw.poster_path,
    backdrop: raw.backdrop_path,
    genres: raw.genres
      ? raw.genres.map((g) => g.name)
      : (raw.genre_ids || []).map((id: number) => genres[id]).filter(Boolean),
    rating: raw.vote_average,
    votes: raw.vote_count,
    runtime: raw.runtime || raw.episode_run_time?.[0],
  };
}
export interface Genre {
  id: number;
  name: string;
}
export type DiscoverSort = "popular" | "newest" | "oldest" | "rating";
export interface DiscoverOptions {
  genre?: number;
  sort?: DiscoverSort;
}

export class CatalogClient {
  constructor(private preferences: Pick<Preferences, "token" | "language">) {}
  get live() {
    return !!this.preferences.token.trim();
  }
  private async get<T>(
    path: string,
    decode: (value: unknown) => T,
    params: Record<string, string> = {},
  ): Promise<T> {
    if (!this.live)
      throw new Error("Connect your TMDB account to browse the catalog.");
    const query = new URLSearchParams({
      language: this.preferences.language,
      ...params,
    });
    const key = `${path}?${query}`;
    let cached: { value: T; expires: number } | undefined;
    try {
      const entry = await storage.cache(key);
      if (entry)
        cached = { value: decode(entry.value), expires: entry.expires };
    } catch {
      /* Catalog can still load if cache is unavailable. */
    }
    if (cached && cached.expires > Date.now()) return cached.value;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`${base}${path}?${query}`, {
        headers: {
          Authorization: `Bearer ${this.preferences.token.trim()}`,
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        const kind =
          response.status === 401 || response.status === 403
            ? "credentials"
            : response.status === 429
              ? "rate-limit"
              : "service";
        throw new CatalogError(
          kind,
          kind === "credentials"
            ? "TMDB did not accept this read access token. Update it in Settings."
            : kind === "rate-limit"
              ? "TMDB is receiving too many requests. Wait a moment, then try again."
              : "TMDB is temporarily unavailable. Please try again shortly.",
        );
      }
      let result: T;
      try {
        const raw: unknown = await response.json();
        result = decode(raw);
      } catch {
        throw new CatalogError(
          "service",
          "TMDB returned unreadable catalog information. Please try again.",
        );
      }
      window.dispatchEvent(
        new CustomEvent("catalog-success", { detail: { client: this, path } }),
      );
      void storage.setCache(key, result, 30 * 60 * 1000).catch(() => {});
      return result;
    } catch (error) {
      const failure =
        error instanceof CatalogError
          ? error
          : new CatalogError(
              "network",
              "Couldn’t reach TMDB. Check your internet connection and try again.",
            );
      failure.path = path;
      announceFailure(failure, this);
      if (cached && failure.kind !== "credentials") return cached.value;
      throw failure;
    } finally {
      window.clearTimeout(timer);
    }
  }
  async home(): Promise<{ movies: Media[]; tv: Media[] }> {
    const [movies, tv] = await Promise.all([
      this.get("/trending/movie/week", (value) =>
        catalogPageSchema.parse(value),
      ),
      this.get("/tv/popular", (value) => catalogPageSchema.parse(value)),
    ]);
    return {
      movies: movies.results.map((r) => normalizeDecoded(r, "movie")),
      tv: tv.results.map((r) => normalizeDecoded(r, "tv")),
    };
  }
  async search(query: string): Promise<Media[]> {
    const data = await this.get(
      "/search/multi",
      (value) => catalogPageSchema.parse(value),
      {
        query,
        include_adult: "false",
      },
    );
    return data.results
      .filter((r) => r.media_type === "movie" || r.media_type === "tv")
      .map((r) => normalizeDecoded(r));
  }
  async genres(type: MediaType): Promise<Genre[]> {
    const data = await this.get(`/genre/${type}/list`, (value) =>
      catalogGenresSchema.parse(value),
    );
    if (!Array.isArray(data.genres))
      throw new Error("Genre choices could not be loaded.");
    return data.genres.filter(
      (g: Genre) => Number.isSafeInteger(g.id) && typeof g.name === "string",
    );
  }
  async discover(
    type: MediaType,
    page = 1,
    options: DiscoverOptions = {},
  ): Promise<{ items: Media[]; more: boolean }> {
    const sort = options.sort || "popular";
    const date = type === "movie" ? "primary_release_date" : "first_air_date";
    const sorts: Record<DiscoverSort, string> = {
      popular: "popularity.desc",
      newest: `${date}.desc`,
      oldest: `${date}.asc`,
      rating: "vote_average.desc",
    };
    const data = await this.get(
      `/discover/${type}`,
      (value) => catalogDiscoverSchema.parse(value),
      {
        page: String(page),
        sort_by: sorts[sort],
        include_adult: "false",
        ...(options.genre === undefined
          ? {}
          : { with_genres: String(options.genre) }),
      },
    );
    return {
      items: data.results.map((r) => normalizeDecoded(r, type)),
      more: page < Math.min(data.total_pages, 500),
    };
  }
  async details(media: Media): Promise<Media> {
    const data = await this.get(
      `/${media.type}/${media.id}`,
      (value) => catalogDetailsSchema.parse(value),
      {
        append_to_response: `credits,images,recommendations,${media.type === "movie" ? "release_dates" : "content_ratings"}`,
        include_image_language: `${this.preferences.language.slice(0, 2)},en,null`,
      },
    );
    const country = this.preferences.language.split("-")[1] || "US";
    const certification =
      media.type === "movie"
        ? data.release_dates?.results
            ?.find((r) => r.iso_3166_1 === country)
            ?.release_dates?.find((r) => r.certification)?.certification
        : data.content_ratings?.results?.find((r) => r.iso_3166_1 === country)
            ?.rating;
    return {
      ...normalizeDecoded(data, media.type),
      certification,
      director: data.credits?.crew?.find((p) => p.job === "Director")?.name,
      cast: data.credits?.cast?.slice(0, 5).map((p) => p.name),
      logo:
        data.images?.logos?.find(
          (r) => r.iso_639_1 === this.preferences.language.slice(0, 2),
        )?.file_path || data.images?.logos?.[0]?.file_path,
      seasons: data.seasons
        ?.filter((s) => s.season_number > 0)
        .map((s) => ({
          number: s.season_number,
          name: s.name,
          episodes: s.episode_count,
        })),
      recommendations: data.recommendations?.results?.map((r) =>
        normalizeDecoded(r, media.type),
      ),
    };
  }
  async episodes(media: Media, season: number): Promise<Episode[]> {
    const data = await this.get(`/tv/${media.id}/season/${season}`, (value) =>
      catalogSeasonSchema.parse(value),
    );
    return data.episodes.map((e) => ({
      id: e.id,
      number: e.episode_number,
      season,
      title: e.name,
      overview: e.overview,
      still: e.still_path,
      runtime: e.runtime,
      airDate: e.air_date,
    }));
  }
}
