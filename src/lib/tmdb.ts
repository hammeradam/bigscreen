import { fetchShowSchedule } from "../features/shows/schedule";
import { catalogRequest } from "../data/catalogTransport";
import type {
  Media,
  MediaType,
  Episode,
  Preferences,
  MovieCollection,
} from "../types";
export const image = (path?: string | null, size = "w500") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;
import {
  catalogMediaSchema,
  catalogCollectionSchema,
  catalogImagesSchema,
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

let nextClient = 0;
export interface CatalogRequest {
  signal?: AbortSignal;
  silent?: boolean;
}
export class CatalogClient {
  constructor(
    private preferences: Pick<Preferences, "token" | "language">,
    readonly scope = `session-${++nextClient}`,
  ) {}
  get language() {
    return this.preferences.language;
  }
  get live() {
    return !!this.preferences.token.trim();
  }
  private async get<T>(
    path: string,
    decode: (value: unknown) => T,
    params: Record<string, string> = {},
    options: CatalogRequest = {},
  ): Promise<T> {
    return catalogRequest(
      { ...this.preferences, owner: options.silent ? undefined : this },
      path,
      decode,
      params,
      options.signal,
    );
  }

  async showSchedule(seriesId: number, options: CatalogRequest = {}) {
    return fetchShowSchedule(seriesId, (path) =>
      this.get(path, (value) => value, {}, options),
    );
  }
  async home(
    options: CatalogRequest = {},
  ): Promise<{ movies: Media[]; tv: Media[] }> {
    const [movies, tv] = await Promise.all([
      this.get(
        "/trending/movie/week",
        (value) => catalogPageSchema.parse(value),
        {},
        options,
      ),
      this.get(
        "/tv/popular",
        (value) => catalogPageSchema.parse(value),
        {},
        options,
      ),
    ]);
    return {
      movies: movies.results.map((r) => normalizeDecoded(r, "movie")),
      tv: tv.results.map((r) => normalizeDecoded(r, "tv")),
    };
  }
  async search(query: string, options: CatalogRequest = {}): Promise<Media[]> {
    // Whole-word matches can fill the first page ahead of popular prefixes.
    // Keep the candidate pool bounded while searching movies and TV separately.
    const groups = await Promise.all(
      (["movie", "tv"] as const).map(async (type) => {
        const load = (page: number) =>
          this.get(
            `/search/${type}`,
            (value) => catalogPageSchema.parse(value),
            { query, include_adult: "false", page: String(page) },
            options,
          );
        const first = await load(1);
        const pages = Math.min(first.total_pages ?? 1, 5);
        const rest = await Promise.all(
          Array.from({ length: Math.max(0, pages - 1) }, (_, i) => load(i + 2)),
        );
        return [first, ...rest].flatMap((page) =>
          page.results.map((raw) => ({ ...raw, media_type: type })),
        );
      }),
    );
    const seen = new Set<string>();
    return groups
      .flat()
      .filter((raw) => {
        const key = `${raw.media_type}:${raw.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
      .map((raw) => normalizeDecoded(raw));
  }

  async genres(
    type: MediaType,
    options: CatalogRequest = {},
  ): Promise<Genre[]> {
    const data = await this.get(
      `/genre/${type}/list`,
      (value) => catalogGenresSchema.parse(value),
      {},
      options,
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
    request: CatalogRequest = {},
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
      request,
    );
    return {
      items: data.results.map((r) => normalizeDecoded(r, type)),
      more: page < Math.min(data.total_pages, 500),
    };
  }
  async titleLogo(type: MediaType, id: number, signal: AbortSignal) {
    const language = this.language.split("-")[0];
    const languages = language === "en" ? ["en"] : [language, "en"];
    return catalogRequest(
      this.preferences,
      `/${type}/${id}/images`,
      (value) => {
        const { logos = [] } = catalogImagesSchema.parse(value);
        for (const locale of languages) {
          const logo = logos.find(
            (item) => item.iso_639_1 === locale && item.file_path,
          );
          if (logo) return logo.file_path;
        }
        return null;
      },
      { include_image_language: languages.join(",") },
      signal,
    );
  }
  // Optional artwork should never raise a connection banner over a usable shelf.
  async backdrop(type: MediaType, id: number, signal: AbortSignal) {
    return catalogRequest(
      this.preferences,
      `/${type}/${id}`,
      (value) => catalogMediaSchema.parse(value).backdrop_path,
      {},
      signal,
    );
  }
  async details(media: Media, options: CatalogRequest = {}): Promise<Media> {
    const data = await this.get(
      `/${media.type}/${media.id}`,
      (value) => catalogDetailsSchema.parse(value),
      {
        append_to_response: `credits,images,recommendations,${media.type === "movie" ? "release_dates" : "content_ratings"}`,
        include_image_language: `${this.preferences.language.slice(0, 2)},en,null`,
      },
      options,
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
      collection:
        media.type === "movie"
          ? (data.belongs_to_collection ?? undefined)
          : undefined,
      director: data.credits?.crew?.find((p) => p.job === "Director")?.name,
      cast: data.credits?.cast?.slice(0, 5).map((p) => p.name),
      castMembers: data.credits?.cast?.slice(0, 12).map((p) => ({
        name: p.name,
        character: p.character,
        profile: p.profile_path,
      })),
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
  async collection(
    id: number,
    options: CatalogRequest = {},
  ): Promise<MovieCollection> {
    // Collection failures stay local to the optional shelf.
    return catalogRequest(
      this.preferences,
      `/collection/${id}`,
      (value) => {
        const data = catalogCollectionSchema.parse(value);
        const seen = new Set<number>();
        const date = (part: CatalogMedia) =>
          /^\d{4}-\d{2}-\d{2}$/.test(part.release_date ?? "")
            ? part.release_date!
            : "9999-99-99";
        return {
          id: data.id,
          name: data.name,
          items: data.parts
            .filter((part) => {
              if (seen.has(part.id)) return false;
              seen.add(part.id);
              return true;
            })
            .sort((a, b) => date(a).localeCompare(date(b)) || a.id - b.id)
            .map((part) => normalizeDecoded(part, "movie")),
        };
      },
      {},
      options.signal,
    );
  }
  async episodes(
    media: Media,
    season: number,
    options: CatalogRequest = {},
  ): Promise<Episode[]> {
    const data = await this.get(
      `/tv/${media.id}/season/${season}`,
      (value) => catalogSeasonSchema.parse(value),
      {},
      options,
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
