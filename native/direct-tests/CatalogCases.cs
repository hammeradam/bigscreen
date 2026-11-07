using System.Net;
using System.Net.Http;
using CineSphere.Direct.Catalog;
using CineSphere.Direct.Host;

internal static class CatalogCases
{
    public static async Task Run(Action<bool, string> check)
    {
        var fake = new FakeCatalog();
        using var fixture = new DirectFixture(catalog: fake);
        var server = fixture.Server;
        var token = await fixture.Pair(check);
        async Task<System.Text.Json.JsonElement> Json(HttpResponseMessage response) => await fixture.Json(response, check);

        check((await fixture.Send("/api/catalog/trending")).StatusCode == HttpStatusCode.Unauthorized, "catalog needs the phone session");
        check((await fixture.Send("/api/catalog/trending", token: token)).StatusCode == HttpStatusCode.Conflict, "no catalog token yields the catalog error");

        check((await fixture.Send("/api/catalog/library")).StatusCode == HttpStatusCode.Unauthorized, "library requires pairing");
        check((await fixture.Send("/api/catalog/library", token: token, body: new { })).StatusCode == HttpStatusCode.MethodNotAllowed, "library is read only");
        using (var snapshot = System.Text.Json.JsonDocument.Parse("{\"saved\":[{\"id\":1,\"title\":\"Alien\"}],\"continuing\":[]}"))
            server.SetLibrary(snapshot.RootElement);
        var library = await Json(await fixture.Send("/api/catalog/library", token: token));
        check(library.GetProperty("saved")[0].GetProperty("title").GetString() == "Alien", "library snapshot survives source disposal and needs no catalog token");
        using (var followed = System.Text.Json.JsonDocument.Parse("{\"saved\":[],\"continuing\":[],\"follows\":[{\"seriesId\":2,\"following\":true,\"remindersEnabled\":true}]}"))
            server.SetLibrary(followed.RootElement);
        var followedLibrary = await Json(await fixture.Send("/api/catalog/library", token: token));
        check(followedLibrary.GetProperty("follows")[0].GetProperty("following").GetBoolean(), "paired library exposes TV following state");
        server.SetCatalogAuth(new HostCatalogAuth("tmdb-token", "en-US"));
        var search = await Json(await fixture.Send("/api/catalog/search?q=alien", token: token));
        check(search.GetProperty("results")[0].GetProperty("title").GetString() == "Alien", "search maps to title summaries");
        check(search.GetProperty("results")[0].GetProperty("type").GetString() == "movie", "search carries the media type");
        check((await fixture.Send("/api/catalog/search?q=", token: token)).StatusCode == HttpStatusCode.BadRequest, "an empty query is rejected");
        check((await fixture.Send("/api/catalog/title?type=book&id=1", token: token)).StatusCode == HttpStatusCode.BadRequest, "an unknown title type is rejected");
        check((await fixture.Send("/api/catalog/title?type=movie&id=0", token: token)).StatusCode == HttpStatusCode.BadRequest, "a non-positive title id is rejected");
        check((await fixture.Send("/api/catalog/season?type=tv&id=2&season=0", token: token)).StatusCode == HttpStatusCode.BadRequest, "a non-positive season is rejected");

        server.SetProgress(new[] { new HostProgressEntry("movie:1", true, 5) });
        var details = await Json(await fixture.Send("/api/catalog/title?type=movie&id=1", token: token));
        check(details.GetProperty("summary").GetProperty("title").GetString() == "Alien", "title details carry the summary");
        check(details.GetProperty("genres")[0].GetString() == "Horror", "title details carry genres");
        check(details.GetProperty("progress").TryGetProperty("movie:1", out var mark) && mark.GetProperty("watched").GetBoolean(), "title details carry progress marks");

        var season = await Json(await fixture.Send("/api/catalog/season?type=tv&id=2&season=1", token: token));
        check(season.GetProperty("episodes")[0].GetProperty("number").GetInt32() == 1, "season episodes are returned");

        fake.Fail = true;
        check((await fixture.Send("/api/catalog/trending", token: token)).StatusCode == HttpStatusCode.BadGateway, "a catalog failure maps to 502");

        await TmdbMapping(check);
    }

    private static async Task TmdbMapping(Action<bool, string> check)
    {
        var listHandler = new StubHandler("{\"results\":[{\"media_type\":\"movie\",\"id\":1,\"title\":\"Alien\",\"release_date\":\"1979-05-25\",\"poster_path\":\"/p.jpg\",\"vote_average\":8.1},{\"media_type\":\"person\",\"id\":9}]}");
        using (var catalog = new TmdbCatalog(new HttpClient(listHandler)))
        {
            var summaries = await catalog.TrendingAsync("token", "en-US", CancellationToken.None);
            check(summaries.Length == 1 && summaries[0].Poster == "https://image.tmdb.org/t/p/w342/p.jpg" && summaries[0].Year == 1979, "tmdb summaries map display fields and skip people");
            check(listHandler.LastUri!.Query.Contains("language=en-US"), "tmdb requests carry the app language");
        }

        var detailHandler = new StubHandler("{\"title\":\"Alien\",\"release_date\":\"1979-05-25\",\"overview\":\"Crew\",\"genres\":[{\"name\":\"Horror\"}],\"runtime\":117,\"vote_average\":8.1,\"seasons\":[{\"season_number\":0,\"name\":\"Specials\",\"episode_count\":2},{\"season_number\":1,\"name\":\"Season 1\",\"episode_count\":8}]}");
        using (var catalog = new TmdbCatalog(new HttpClient(detailHandler)))
        {
            var details = await catalog.TitleAsync("movie", 1, "token", "en-US", CancellationToken.None);
            check(details != null && details.Genres[0] == "Horror" && details.Runtime == 117, "tmdb details map genres and runtime");
            check(details!.Seasons.Length == 1 && details.Seasons[0].Number == 1, "tmdb details skip specials");
        }

        var seasonHandler = new StubHandler("{\"episodes\":[{\"season_number\":1,\"episode_number\":1,\"name\":\"Pilot\",\"air_date\":\"2020-01-01\",\"runtime\":45}]}");
        using (var catalog = new TmdbCatalog(new HttpClient(seasonHandler)))
        {
            var episodes = await catalog.SeasonAsync("tv", 2, 1, "token", "en-US", CancellationToken.None);
            check(episodes != null && episodes[0].Title == "Pilot" && episodes[0].Runtime == 45, "tmdb season maps episode fields");
        }
    }

    private sealed class StubHandler : HttpMessageHandler
    {
        private readonly string body;
        public Uri? LastUri;
        public StubHandler(string body) => this.body = body;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastUri = request.RequestUri;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body) });
        }
    }

    private sealed class FakeCatalog : ICatalogSource
    {
        public bool Fail;
        public void Dispose() { }
        public Task<CatalogSummary[]> TrendingAsync(string token, string language, CancellationToken cancellationToken) =>
            Respond(new[] { new CatalogSummary("movie", 1, "Alien", 1979, null, 8.1) });
        public Task<CatalogSummary[]> SearchAsync(string query, string token, string language, CancellationToken cancellationToken) =>
            Respond(new[] { new CatalogSummary("movie", 1, "Alien", 1979, null, 8.1) });
        public Task<CatalogDetails?> TitleAsync(string type, long id, string token, string language, CancellationToken cancellationToken) =>
            Fail
                ? throw new InvalidOperationException("catalog down")
                : Task.FromResult<CatalogDetails?>(new CatalogDetails(new CatalogSummary("movie", 1, "Alien", 1979, null, 8.1), "Crew", new[] { "Horror" }, 117, System.Array.Empty<CatalogSeason>()));
        public Task<CatalogEpisode[]> SeasonAsync(string type, long id, int season, string token, string language, CancellationToken cancellationToken) =>
            Respond(new[] { new CatalogEpisode(1, 1, "Pilot", "2020-01-01", 45) });
        private Task<T> Respond<T>(T value) =>
            Fail ? throw new InvalidOperationException("catalog down") : Task.FromResult(value);
    }
}
