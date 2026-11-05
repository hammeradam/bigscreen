using System.Net;
using System.Linq;
using System.Text.Json;
using CineSphere.Direct.Host;
using CineSphere.Direct.Remote;

internal static class SessionCases
{
    public static async Task Run(Action<bool, string> check)
    {
        await NowPlaying(check);
        await ProviderContext(check);
        await ProviderNext(check);
        await TextCommands(check);
        var now = DateTimeOffset.UtcNow;
        var store = new FakeStore();
        string token;
        using (var first = new DirectFixture(clock: () => now, store: store))
        {
            token = await first.Pair(check);
            check(store.Record?.Token == token && store.Record?.Name == "Test phone", "approval saves the session record");
        }
        using (var second = new DirectFixture(clock: () => now, store: store))
        {
            check((await second.Json(await second.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "a stored session survives a restart");
            check((await second.Send("/api/state", token: token)).IsSuccessStatusCode, "the stored token still authorizes");
            store.Saves = 0;
            now = now.AddHours(2);
            await second.Json(await second.Send("/api/state", token: token), check);
            check(store.Saves == 1 && store.Record!.LastUsed == now.ToUnixTimeMilliseconds(), "a used session slides its expiry");
            store.Saves = 0;
            now = now.AddMinutes(30);
            await second.Json(await second.Send("/api/state", token: token), check);
            check(store.Saves == 0, "touch writes are throttled to one per hour");
        }
        now = now.AddDays(31);
        using (var expired = new DirectFixture(clock: () => now, store: store))
        {
            check(!(await expired.Json(await expired.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "an expired record is not restored");
            check((await expired.Send("/api/state", token: token)).StatusCode == HttpStatusCode.Unauthorized, "an expired token is rejected");
        }

        now = DateTimeOffset.UtcNow;
        store.Record = null;
        using (var paused = new DirectFixture(clock: () => now, store: store))
        {
            token = await paused.Pair(check);
            paused.Server.SetActive(false);
            check((await paused.Send("/api/state", token: token)).StatusCode == HttpStatusCode.ServiceUnavailable, "a paused app answers 503 for a valid token");
            check((await paused.Send("/api/state", token: "wrong")).StatusCode == HttpStatusCode.Unauthorized, "a wrong token is still 401 while paused");
            check((await paused.Send("/api/disconnect", new { }, token)).IsSuccessStatusCode, "a paused app honors Disconnect");
            check(store.Record == null, "revoke clears the stored record");
        }

        store.Record = null;
        using (var replace = new DirectFixture(clock: () => now, store: store))
        {
            string firstToken = await replace.Pair(check);
            string secondToken = await replace.Pair(check);
            check(secondToken != firstToken, "a second pairing issues a new token");
            check(store.Record?.Token == secondToken, "a second pairing replaces the stored record");
            check((await replace.Send("/api/state", token: firstToken)).StatusCode == HttpStatusCode.Unauthorized, "the replaced token no longer works");
        }

        now = DateTimeOffset.UtcNow;
        store.Record = null;
        using (var live = new DirectFixture(clock: () => now, store: store))
        {
            var liveToken = await live.Pair(check);
            now = now.AddDays(31);
            check((await live.Send("/api/state", token: liveToken)).StatusCode == HttpStatusCode.Unauthorized, "an expired live session is rejected");
            check(store.Record == null, "an expired live session clears the record");
        }

        now = DateTimeOffset.UtcNow;
        store.Record = new PhoneSessionRecord("bad", "Phone", long.MaxValue);
        using (var invalid = new DirectFixture(clock: () => now, store: store))
        {
            check(!(await invalid.Json(await invalid.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "an out-of-range timestamp is ignored");
            check(store.Record == null, "an out-of-range timestamp is cleared");
        }

        var directory = Path.Combine(Path.GetTempPath(), "phone-session-" + Guid.NewGuid());
        Directory.CreateDirectory(directory);
        try
        {
            string path = Path.Combine(directory, "phone-session.json");
            File.WriteAllText(path, "not json");
            check(new JsonPhoneSessionStore(directory).Load() == null, "a corrupt store file is ignored");
            File.WriteAllText(path, "{\"Token\":\"x\",\"Name\":\"y\",\"LastUsed\":9223372036854775807}");
            check(new JsonPhoneSessionStore(directory).Load() == null, "an out-of-range timestamp store file is ignored");
            File.WriteAllText(path, new string('a', 5000));
            check(new JsonPhoneSessionStore(directory).Load() == null, "an oversized store file is ignored");
            var json = new JsonPhoneSessionStore(directory);
            json.Clear();
            json.Save(new PhoneSessionRecord("abc", "Phone", 5));
            check(json.Load() is { Token: "abc", Name: "Phone", LastUsed: 5 }, "the JSON store round-trips");
            json.Clear();
            check(json.Load() == null, "clearing removes the store file");
        }
        finally
        {
            Directory.Delete(directory, true);
        }
    }

    private static async Task NowPlaying(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var token = await fixture.Pair(check);
        await fixture.Send("/tv/state", new
        {
            title = "Home",
            fields = Array.Empty<object>(),
            nowPlaying = new
            {
                title = "Dune: Part Two",
                poster = "https://image.tmdb.org/t/p/w342/poster.jpg",
                type = "movie",
                season = (int?)null,
                episode = (int?)null,
                episodeTitle = (string?)null,
                hasNext = false
            }
        }, tv: true);
        var state = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(state.GetProperty("nowPlaying").GetProperty("title").GetString() == "Dune: Part Two", "app now-playing reaches the phone");
        check(!state.GetProperty("nowPlaying").GetProperty("hasNext").GetBoolean(), "a movie has no next episode");

        var rejected = await fixture.Send("/tv/state", new { title = "Home", fields = Array.Empty<object>(), nowPlaying = new { title = "Bad", poster = "http://evil.test/x.jpg", type = "movie", hasNext = false } }, tv: true);
        check(rejected.StatusCode == HttpStatusCode.BadRequest, "a non-TMDB poster is rejected");
        var after = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(after.GetProperty("nowPlaying").GetProperty("title").GetString() == "Dune: Part Two", "a rejected report does not replace the last valid card");

        var longTitle = await fixture.Send("/tv/state", new { title = "Home", fields = Array.Empty<object>(), nowPlaying = new { title = new string('x', 161), poster = (string?)null, type = "movie", hasNext = false } }, tv: true);
        check(longTitle.StatusCode == HttpStatusCode.BadRequest, "an overlong title is rejected");
        var missingEpisode = await fixture.Send("/tv/state", new { title = "Home", fields = Array.Empty<object>(), nowPlaying = new { title = "The Last of Us", poster = (string?)null, type = "tv", season = 2, hasNext = true } }, tv: true);
        check(missingEpisode.StatusCode == HttpStatusCode.BadRequest, "a tv card requires an episode");
        var movieSeason = await fixture.Send("/tv/state", new { title = "Home", fields = Array.Empty<object>(), nowPlaying = new { title = "Dune", poster = (string?)null, type = "movie", season = 1, hasNext = false } }, tv: true);
        check(movieSeason.StatusCode == HttpStatusCode.BadRequest, "a movie card rejects a season");

        await fixture.Send("/tv/state", new
        {
            title = "Home",
            fields = Array.Empty<object>(),
            nowPlaying = new
            {
                title = "The Last of Us",
                poster = (string?)null,
                type = "tv",
                season = 2,
                episode = 5,
                episodeTitle = "When We Are in Need",
                hasNext = true
            }
        }, tv: true);
        var tvState = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(tvState.GetProperty("nowPlaying").GetProperty("season").GetInt32() == 2 && tvState.GetProperty("nowPlaying").GetProperty("episode").GetInt32() == 5, "a tv card carries its season and episode");

        await fixture.Send("/tv/state", new { title = "Home", fields = Array.Empty<object>() }, tv: true);
        var absent = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(absent.GetProperty("nowPlaying").ValueKind == JsonValueKind.Null, "a state without now-playing clears the card");

        await fixture.Send("/tv/state", new { title = "Home", fields = Array.Empty<object>(), nowPlaying = new { title = "Dune: Part Two", poster = (string?)null, type = "movie", hasNext = false } }, tv: true);
        fixture.Server.SetActive(false);
        fixture.Server.SetActive(true);
        var cleared = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(cleared.GetProperty("nowPlaying").ValueKind == JsonValueKind.Null, "pausing the app clears now-playing");
    }

    private static async Task TextCommands(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var token = await fixture.Pair(check);
        await fixture.Json(await fixture.Send("/tv/state", new
        {
            title = "Search",
            fields = new[]
            {
                new { id = "search", label = "Search", type = "text" },
                new { id = "url", label = "URL", type = "url" }
            }
        }, tv: true), check);
        var insert = await fixture.Send("/api/command", new { type = "insert", fieldId = "search", text = "dune" }, token, revision: true);
        check(insert.IsSuccessStatusCode, "live insert is accepted");
        var queued = await fixture.Json(await fixture.Send("/tv/commands", tv: true), check);
        var command = queued.GetProperty("commands")[0];
        check(command.GetProperty("type").GetString() == "insert" && command.GetProperty("text").GetString() == "dune", "live insert is queued for the app");
        check((await fixture.Send("/api/command", new { type = "insert", fieldId = "missing", text = "x" }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "insert requires a known field");
        check((await fixture.Send("/api/command", new { type = "insert", fieldId = "search", text = "" }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "empty insert is rejected");
        check((await fixture.Send("/api/command", new { type = "insert", fieldId = "search", text = new string('x', RemoteProtocol.TextLimit + 1) }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "insert respects the text limit");
        check((await fixture.Send("/api/command", new { type = "backspace", fieldId = "search", count = 1 }, token, revision: true)).IsSuccessStatusCode, "backspace is accepted");
        check((await fixture.Send("/api/command", new { type = "backspace", fieldId = "search", count = RemoteProtocol.BackspaceLimit + 1 }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "backspace count is bounded");
        check((await fixture.Send("/api/command", new { type = "field", direction = "next" }, token, revision: true)).IsSuccessStatusCode, "next-field navigation is accepted");
        check((await fixture.Send("/api/command", new { type = "field", fieldId = "url" }, token, revision: true)).IsSuccessStatusCode, "direct field focus is accepted");
        check((await fixture.Send("/api/command", new { type = "field", direction = "sideways" }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "invalid field direction is rejected");
        check((await fixture.Send("/api/command", new { type = "field", fieldId = "missing" }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "unknown field focus is rejected");
        check((await fixture.Send("/api/command", new { type = "submit", text = "secret" }, token, revision: true)).IsSuccessStatusCode, "submit is accepted");
        var remaining = await fixture.Json(await fixture.Send("/tv/commands", tv: true), check);
        var later = remaining.GetProperty("commands").EnumerateArray().ToArray();
        check(later.Any(c => c.GetProperty("type").GetString() == "backspace" && c.GetProperty("count").GetInt32() == 1), "backspace is queued for the app");
        check(later.Any(c => c.GetProperty("type").GetString() == "field" && c.GetProperty("direction").GetString() == "next"), "field navigation is queued for the app");
        check(later.Any(c => c.GetProperty("type").GetString() == "submit" && c.GetProperty("text").ValueKind == JsonValueKind.Null), "submit drops an irrelevant text value");
    }

    private static async Task ProviderContext(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var token = await fixture.Pair(check);
        var server = fixture.Server;
        var nowPlaying = new HostNowPlaying("The Last of Us", "https://image.tmdb.org/t/p/w342/p.jpg", "tv", 2, 5, "When We Are in Need", true);
        server.SetProviderContext(new HostProviderContext("launch-1", nowPlaying, "tv", 5, 2, 6));
        server.ActivateProviderContext("launch-1");
        server.UpdateProviderState("VidSrc player");
        var providerState = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(providerState.GetProperty("nowPlaying").GetProperty("title").GetString() == "The Last of Us", "provider mode exposes the launch context");
        server.SetAppMode();
        var appState = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(appState.GetProperty("nowPlaying").ValueKind == JsonValueKind.Null, "returning to the app clears the provider card");

        server.UpdateProviderState("VidSrc player");
        server.ActivateProviderContext("launch-1");
        server.SetProviderContext(new HostProviderContext("launch-1", nowPlaying, "tv", 5, 2, 6));
        var late = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(late.GetProperty("nowPlaying").GetProperty("title").GetString() == "The Last of Us", "a late context adopts the active launch");

        server.SetAppMode();
        server.SetProviderContext(new HostProviderContext("launch-cancelled", nowPlaying, "tv", 5, 2, 6));
        await fixture.Send("/tv/provider/cancel", new { launchId = "launch-cancelled" }, tv: true);
        server.ActivateProviderContext("launch-cancelled");
        server.UpdateProviderState("VidSrc player");
        var cancelled = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(cancelled.GetProperty("nowPlaying").ValueKind == JsonValueKind.Null, "a cancelled launch has no provider card");

        server.SetAppMode();
        server.SetProviderContext(new HostProviderContext("launch-1", nowPlaying, "tv", 5, 2, 6));
        server.ActivateProviderContext("launch-2");
        server.UpdateProviderState("VidSrc player");
        var mismatched = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(mismatched.GetProperty("nowPlaying").ValueKind == JsonValueKind.Null, "a mismatched launch does not activate the pending context");
        server.ActivateProviderContext("launch-1");
        var noResurrection = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(noResurrection.GetProperty("nowPlaying").ValueKind == JsonValueKind.Null, "a mismatched launch consumes the pending context");
    }

    private static async Task ProviderNext(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var token = await fixture.Pair(check);
        var server = fixture.Server;
        var nowPlaying = new HostNowPlaying("The Last of Us", null, "tv", 2, 5, "When We Are in Need", true);
        server.SetProviderContext(new HostProviderContext("launch-1", nowPlaying, "tv", 5, 2, 6));
        server.ActivateProviderContext("launch-1");
        server.UpdateProviderState("VidSrc player");
        var accepted = await fixture.Json(await fixture.Send("/api/command", new { type = "next", hostRevision = fixture.Server.HostRevision }, token), check);
        check(accepted.GetProperty("accepted").GetBoolean(), "provider next is accepted");
        check(!server.TryDequeueNative(out _), "a provider next never reaches the native command queue");
        check(server.TryDequeueNext(out var target) && target is { TitleId: 5, Season: 2, Episode: 6 }, "provider next queues the next target");
        check(!server.TryDequeueNext(out _), "a next target is delivered once");
        var state = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(state.GetProperty("notice").GetString() == "Starting next episode…", "the phone sees the transition notice");

        await fixture.Json(await fixture.Send("/api/command", new { type = "next", hostRevision = fixture.Server.HostRevision }, token), check);
        await fixture.Json(await fixture.Send("/api/command", new { type = "next", hostRevision = fixture.Server.HostRevision }, token), check);
        check(server.TryDequeueNext(out var repeated) && repeated == new ProviderNextTarget("tv", 5, 2, 6), "a second next still yields the same target");
        check(!server.TryDequeueNext(out _), "a repeated next delivers one target");

        server.SetAppMode();
        server.UpdateProviderState("VidSrc player");
        var missing = await fixture.Send("/api/command", new { type = "next", hostRevision = fixture.Server.HostRevision }, token);
        check(missing.StatusCode == HttpStatusCode.Conflict, "provider next without a target is rejected");
        var error = JsonDocument.Parse(await missing.Content.ReadAsStringAsync()).RootElement;
        check(error.GetProperty("error").GetString() == "no-next", "a rejected next reports no-next");

        server.SetProviderContext(new HostProviderContext("launch-2", nowPlaying, "tv", 5, 2, 6));
        server.ActivateProviderContext("launch-2");
        server.UpdateProviderState("VidSrc player");
        await fixture.Json(await fixture.Send("/api/command", new { type = "next", hostRevision = fixture.Server.HostRevision }, token), check);
        server.SetAppMode();
        check(!server.TryDequeueNext(out _), "returning to the app discards a queued next");
    }

    private sealed class FakeStore : IPhoneSessionStore
    {
        public PhoneSessionRecord? Record;
        public int Saves;
        public PhoneSessionRecord? Load() => Record;
        public void Save(PhoneSessionRecord record)
        {
            Record = record;
            Saves++;
        }
        public void Clear() => Record = null;
    }
}
