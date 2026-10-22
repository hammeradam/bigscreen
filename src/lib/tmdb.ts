import type { Media, MediaType, Episode, Preferences } from "../types";
import { catalog, demoEpisodes } from "../data/catalog";
import { storage } from "./storage";
const base = "https://api.themoviedb.org/3";
export const image = (path?: string | null, size = "w500") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;
type Raw = Record<string, any>;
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
export function normalize(raw: Raw, type?: MediaType): Media {
  return {
    id: raw.id,
    type: type || raw.media_type,
    title: raw.title || raw.name,
    overview: raw.overview || "",
    year: (raw.release_date || raw.first_air_date || "").slice(0, 4),
    poster: raw.poster_path,
    backdrop: raw.backdrop_path,
    genres: raw.genres
      ? raw.genres.map((g: Raw) => g.name)
      : (raw.genre_ids || []).map((id: number) => genres[id]).filter(Boolean),
    rating: raw.vote_average,
    votes: raw.vote_count,
    runtime: raw.runtime || raw.episode_run_time?.[0],
  };
}
export class CatalogClient {
  constructor(private preferences: Preferences) {}
  get live() {
    return !!this.preferences.token.trim();
  }
  private async get(
    path: string,
    params: Record<string, string> = {},
  ): Promise<any> {
    const query = new URLSearchParams({
      language: this.preferences.language,
      ...params,
    });
    const key = `${path}?${query}`;
    let cached: { value: any; expires: number } | undefined;
    try {
      cached = await storage.cache(key);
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
      if (!response.ok)
        throw new Error(
          response.status === 401
            ? "TMDB did not accept this read access token. Check it in Settings."
            : `TMDB request failed (${response.status}). Please try again.`,
        );
      const result = await response.json();
      void storage.setCache(key, result, 30 * 60 * 1000).catch(() => {});
      return result;
    } catch (error) {
      // Stale metadata is useful offline, but never mask rejected credentials.
      if (
        cached &&
        !(error instanceof Error && error.message.includes("token"))
      )
        return cached.value;
      throw error;
    } finally {
      window.clearTimeout(timer);
    }
  }
  async home(): Promise<{ movies: Media[]; tv: Media[] }> {
    if (!this.live)
      return {
        movies: catalog.filter((m) => m.type === "movie"),
        tv: catalog.filter((m) => m.type === "tv"),
      };
    const [movies, tv] = await Promise.all([
      this.get("/trending/movie/week"),
      this.get("/tv/popular"),
    ]);
    return {
      movies: movies.results.map((r: Raw) => normalize(r, "movie")),
      tv: tv.results.map((r: Raw) => normalize(r, "tv")),
    };
  }
  async search(query: string): Promise<Media[]> {
    if (!this.live)
      return catalog.filter((m) =>
        `${m.title} ${m.genres.join(" ")}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      );
    const data = await this.get("/search/multi", {
      query,
      include_adult: "false",
    });
    return data.results
      .filter((r: Raw) => r.media_type === "movie" || r.media_type === "tv")
      .map((r: Raw) => normalize(r));
  }
  async discover(
    type: MediaType,
    page = 1,
  ): Promise<{ items: Media[]; more: boolean }> {
    if (!this.live)
      return { items: catalog.filter((m) => m.type === type), more: false };
    const data = await this.get(`/discover/${type}`, {
      page: String(page),
      sort_by: "popularity.desc",
      include_adult: "false",
    });
    return {
      items: data.results.map((r: Raw) => normalize(r, type)),
      more: page < data.total_pages,
    };
  }
  async details(media: Media): Promise<Media> {
    if (!this.live)
      return {
        ...media,
        recommendations: catalog
          .filter((m) => m.type === media.type && m.id !== media.id)
          .slice(0, 6),
      };
    const data = await this.get(`/${media.type}/${media.id}`, {
      append_to_response: `credits,images,recommendations,${media.type === "movie" ? "release_dates" : "content_ratings"}`,
      include_image_language: `${this.preferences.language.slice(0, 2)},en,null`,
    });
    const country = this.preferences.language.split("-")[1] || "US";
    const certification =
      media.type === "movie"
        ? data.release_dates?.results
            ?.find((r: Raw) => r.iso_3166_1 === country)
            ?.release_dates?.find((r: Raw) => r.certification)?.certification
        : data.content_ratings?.results?.find(
            (r: Raw) => r.iso_3166_1 === country,
          )?.rating;
    return {
      ...normalize(data, media.type),
      certification,
      director: data.credits?.crew?.find((p: Raw) => p.job === "Director")
        ?.name,
      cast: data.credits?.cast?.slice(0, 5).map((p: Raw) => p.name),
      logo:
        data.images?.logos?.find(
          (r: Raw) => r.iso_639_1 === this.preferences.language.slice(0, 2),
        )?.file_path || data.images?.logos?.[0]?.file_path,
      seasons: data.seasons
        ?.filter((s: Raw) => s.season_number > 0)
        .map((s: Raw) => ({
          number: s.season_number,
          name: s.name,
          episodes: s.episode_count,
        })),
      recommendations: data.recommendations?.results?.map((r: Raw) =>
        normalize(r, media.type),
      ),
    };
  }
  async episodes(media: Media, season: number): Promise<Episode[]> {
    if (!this.live)
      return media.id === 100088 && season === 1 ? demoEpisodes : [];
    const data = await this.get(`/tv/${media.id}/season/${season}`);
    return data.episodes.map((e: Raw) => ({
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
