using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace CineSphere.Direct.Catalog;

public sealed class TmdbCatalog : ICatalogSource
{
    private const string BaseUrl = "https://api.themoviedb.org/3";
    private const string PosterBase = "https://image.tmdb.org/t/p/w342";
    private static readonly TimeSpan ListTtl = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan DetailTtl = TimeSpan.FromMinutes(5);
    private readonly HttpClient http;
    private readonly bool ownsHttp;
    private readonly object gate = new();
    private readonly Dictionary<string, (DateTimeOffset At, object Value)> cache = new();

    public TmdbCatalog(HttpClient? http = null)
    {
        ownsHttp = http == null;
        this.http = http ?? new HttpClient { Timeout = TimeSpan.FromSeconds(4) };
    }

    public Task<CatalogSummary[]> TrendingAsync(string token, string language, CancellationToken cancellationToken) =>
        Cached($"trending:{Language(language)}", ListTtl, async () =>
            MapList(await Get("/trending/all/week", token, language, cancellationToken)));

    public Task<CatalogSummary[]> SearchAsync(string query, string token, string language, CancellationToken cancellationToken) =>
        Cached($"search:{Language(language)}:{query}", ListTtl, async () =>
            MapList(await Get("/search/multi?query=" + Uri.EscapeDataString(query), token, language, cancellationToken)));

    public Task<CatalogDetails?> TitleAsync(string type, long id, string token, string language, CancellationToken cancellationToken) =>
        Cached($"{type}:{id}:{Language(language)}", DetailTtl, async () =>
            MapDetails(type, id, await Get($"/{type}/{id}", token, language, cancellationToken)));

    public Task<CatalogEpisode[]> SeasonAsync(string type, long id, int season, string token, string language, CancellationToken cancellationToken) =>
        Cached($"{type}:{id}:{season}:{Language(language)}", DetailTtl, async () =>
            MapEpisodes(await Get($"/{type}/{id}/season/{season}", token, language, cancellationToken)));

    private async Task<T> Cached<T>(string key, TimeSpan ttl, Func<Task<T>> load)
    {
        lock (gate)
            if (cache.TryGetValue(key, out var hit) && DateTimeOffset.UtcNow - hit.At < ttl && hit.Value is T typed)
                return typed;
        T value = await load().ConfigureAwait(false);
        lock (gate)
            cache[key] = (DateTimeOffset.UtcNow, value!);
        return value;
    }

    private static string Language(string language) =>
        string.IsNullOrWhiteSpace(language) ? "en-US" : language;

    private async Task<JsonElement> Get(string path, string token, string language, CancellationToken cancellationToken)
    {
        string separator = path.Contains('?') ? "&" : "?";
        string url = BaseUrl + path + separator + "language=" + Uri.EscapeDataString(Language(language)) + "&include_adult=false";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
        response.EnsureSuccessStatusCode();
        using var stream = await response.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
        using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken).ConfigureAwait(false);
        return document.RootElement.Clone();
    }

    private static CatalogSummary[] MapList(JsonElement root) =>
        root.ValueKind == JsonValueKind.Object && root.TryGetProperty("results", out var results) && results.ValueKind == JsonValueKind.Array
            ? results.EnumerateArray().Select(MapSummary).Where(summary => summary != null).Select(summary => summary!).ToArray()
            : Array.Empty<CatalogSummary>();

    private static CatalogSummary? MapSummary(JsonElement item)
    {
        string type = String(item, "media_type") ?? (item.TryGetProperty("title", out _) ? "movie" : "tv");
        if (type is not ("movie" or "tv"))
            return null;
        if (!item.TryGetProperty("id", out var idValue) || !idValue.TryGetInt64(out long id) || id <= 0)
            return null;
        string title = String(item, "title") ?? String(item, "name") ?? "";
        if (title.Length == 0)
            return null;
        string? date = String(item, "release_date") ?? String(item, "first_air_date");
        int? year = DateTime.TryParse(date, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed) ? parsed.Year : null;
        string? path = String(item, "poster_path");
        string? poster = path is { Length: > 0 } ? PosterBase + path : null;
        double? rating = item.TryGetProperty("vote_average", out var vote) && vote.ValueKind == JsonValueKind.Number && vote.TryGetDouble(out double score) ? score : null;
        return new CatalogSummary(type, id, title, year, poster, rating);
    }

    private static CatalogDetails? MapDetails(string type, long id, JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object)
            return null;
        string title = String(root, "title") ?? String(root, "name") ?? "";
        if (title.Length == 0)
            return null;
        string? date = String(root, "release_date") ?? String(root, "first_air_date");
        int? year = DateTime.TryParse(date, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed) ? parsed.Year : null;
        string? path = String(root, "poster_path");
        string? poster = path is { Length: > 0 } ? PosterBase + path : null;
        double? rating = root.TryGetProperty("vote_average", out var vote) && vote.ValueKind == JsonValueKind.Number && vote.TryGetDouble(out double score) ? score : null;
        string[] genres = root.TryGetProperty("genres", out var genreValues) && genreValues.ValueKind == JsonValueKind.Array
            ? genreValues.EnumerateArray().Select(genre => String(genre, "name")).Where(name => !string.IsNullOrEmpty(name)).Select(name => name!).ToArray()
            : Array.Empty<string>();
        int? runtime = null;
        if (type == "movie" && root.TryGetProperty("runtime", out var movieRuntime) && movieRuntime.ValueKind == JsonValueKind.Number && movieRuntime.TryGetInt32(out int minutes))
            runtime = minutes;
        else if (root.TryGetProperty("episode_run_time", out var episodeRuntimes) && episodeRuntimes.ValueKind == JsonValueKind.Array)
        {
            var first = episodeRuntimes.EnumerateArray().FirstOrDefault();
            if (first.ValueKind == JsonValueKind.Number && first.TryGetInt32(out int episodeMinutes))
                runtime = episodeMinutes;
        }
        CatalogSeason[] seasons = root.TryGetProperty("seasons", out var seasonValues) && seasonValues.ValueKind == JsonValueKind.Array
            ? seasonValues.EnumerateArray()
                .Where(season => season.TryGetProperty("season_number", out var number) && number.TryGetInt32(out int value) && value >= 1)
                .Select(season => new CatalogSeason(
                    season.GetProperty("season_number").GetInt32(),
                    String(season, "name") ?? "Season",
                    season.TryGetProperty("episode_count", out var count) && count.TryGetInt32(out int episodes) ? episodes : 0))
                .ToArray()
            : Array.Empty<CatalogSeason>();
        return new CatalogDetails(new CatalogSummary(type, id, title, year, poster, rating), String(root, "overview"), genres, runtime, seasons);
    }

    private static CatalogEpisode[] MapEpisodes(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("episodes", out var episodes) || episodes.ValueKind != JsonValueKind.Array)
            return Array.Empty<CatalogEpisode>();
        return episodes.EnumerateArray()
            .Where(episode => episode.TryGetProperty("season_number", out var season) && season.TryGetInt32(out int seasonNumber) && seasonNumber >= 1
                && episode.TryGetProperty("episode_number", out var number) && number.TryGetInt32(out int episodeNumber) && episodeNumber >= 1)
            .Select(episode => new CatalogEpisode(
                episode.GetProperty("season_number").GetInt32(),
                episode.GetProperty("episode_number").GetInt32(),
                String(episode, "name") ?? "Episode " + episode.GetProperty("episode_number").GetInt32(),
                String(episode, "air_date"),
                episode.TryGetProperty("runtime", out var runtime) && runtime.ValueKind == JsonValueKind.Number && runtime.TryGetInt32(out int minutes) ? minutes : null))
            .ToArray();
    }

    private static string? String(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    public void Dispose()
    {
        if (ownsHttp)
            http.Dispose();
    }
}
