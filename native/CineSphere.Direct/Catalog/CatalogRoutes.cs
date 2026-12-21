using System;
using System.Collections.Generic;
using System.Net;
using System.Threading;
using System.Threading.Tasks;
using CineSphere.Direct.Remote;
namespace CineSphere.Direct.Catalog;

internal sealed class CatalogRoutes
{
    private readonly RemoteSession session;
    private readonly ICatalogSource? catalog;
    private readonly CancellationToken shutdown;
    private readonly Func<object> librarySnapshot;
    private readonly Func<long, bool> following;
    private readonly Func<string, long, Dictionary<string, object>> progress;
    public CatalogRoutes(RemoteSession session, ICatalogSource? catalog, CancellationToken shutdown, Func<object> librarySnapshot, Func<long, bool> following, Func<string, long, Dictionary<string, object>> progress)
    {
        this.session = session;
        this.catalog = catalog;
        this.shutdown = shutdown;
        this.librarySnapshot = librarySnapshot;
        this.following = following;
        this.progress = progress;
    }
    public async Task<object> Route(HttpListenerRequest request)
    {
        string? authorization = request.Headers["Authorization"];
        if (!session.IsPaired(authorization))
            throw new RemoteRequestError(401);
        if (session.ExpireIfStale(authorization))
            throw new RemoteRequestError(401);
        if (!session.Active)
            throw new RemoteRequestError(503, new
            {
                error = "sleeping"
            });
        session.Touch(authorization);
        if (request.HttpMethod != "GET")
            throw new RemoteRequestError(405);
        if (request.Url!.AbsolutePath == "/api/catalog/library")
        {
            return librarySnapshot();
        }
        var auth = session.CatalogAuth;
        if (auth == null || auth.Token.Length == 0 || catalog == null)
            throw new RemoteRequestError(409, new
            {
                error = "catalog"
            });
        string path = request.Url!.AbsolutePath;
        var query = request.QueryString;
        try
        {
            if (path == "/api/catalog/trending")
                return new
                {
                    results = await catalog.TrendingAsync(auth.Token, auth.Language, shutdown).ConfigureAwait(false)
                };
            if (path == "/api/catalog/search")
            {
                string text = (query["q"] ?? "").Trim();
                if (text.Length is < 1 or > 80)
                    throw new RemoteRequestError(400);
                return new
                {
                    results = await catalog.SearchAsync(text, auth.Token, auth.Language, shutdown).ConfigureAwait(false)
                };
            }
            if (path == "/api/catalog/title")
            {
                string type = query["type"] ?? "";
                if (type is not ("movie" or "tv") || !long.TryParse(query["id"], out long id) || id is < 1 or > 1_000_000_000)
                    throw new RemoteRequestError(400);
                var details = await catalog.TitleAsync(type, id, auth.Token, auth.Language, shutdown).ConfigureAwait(false)
                    ?? throw new RemoteRequestError(404);
                return new
                {
                    summary = details.Summary,
                    overview = details.Overview,
                    genres = details.Genres,
                    runtime = details.Runtime,
                    seasons = details.Seasons,
                    following = type == "tv" && following(id),
                    progress = progress(type, id)
                };
            }
            if (path == "/api/catalog/season")
            {
                string type = query["type"] ?? "";
                if (type is not ("movie" or "tv") || !long.TryParse(query["id"], out long id) || id is < 1 or > 1_000_000_000
                    || !int.TryParse(query["season"], out int season) || season is < 1 or > 1000)
                    throw new RemoteRequestError(400);
                var episodes = await catalog.SeasonAsync(type, id, season, auth.Token, auth.Language, shutdown).ConfigureAwait(false);
                return new
                {
                    episodes
                };
            }
            throw new RemoteRequestError(404);
        }
        catch (RemoteRequestError) { throw; }
        catch (OperationCanceledException) { throw; }
        catch (Exception) { throw new RemoteRequestError(502, new { error = "catalog-unavailable" }); }
    }
}
