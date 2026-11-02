using System;
using System.Threading;
using System.Threading.Tasks;

namespace CineSphere.Direct.Catalog;

// Display fields only. Tokens, raw TMDB payloads and media URLs never leave
// this layer.
public sealed record CatalogSummary(string Type, long Id, string Title, int? Year, string? Poster, double? Rating);
public sealed record CatalogSeason(int Number, string Name, int EpisodeCount);
public sealed record CatalogEpisode(int Season, int Number, string Title, string? AirDate, int? Runtime);
public sealed record CatalogDetails(CatalogSummary Summary, string? Overview, string[] Genres, int? Runtime, CatalogSeason[] Seasons);

public interface ICatalogSource : IDisposable
{
    Task<CatalogSummary[]> TrendingAsync(string token, string language, CancellationToken cancellationToken);
    Task<CatalogSummary[]> SearchAsync(string query, string token, string language, CancellationToken cancellationToken);
    Task<CatalogDetails?> TitleAsync(string type, long id, string token, string language, CancellationToken cancellationToken);
    Task<CatalogEpisode[]> SeasonAsync(string type, long id, int season, string token, string language, CancellationToken cancellationToken);
}
