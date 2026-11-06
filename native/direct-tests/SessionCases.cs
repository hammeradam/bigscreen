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
        var noticeNow = DateTimeOffset.UtcNow;
        using (var noticed = new DirectFixture(clock: () => noticeNow))
        {
            string noticeToken = await noticed.Pair(check);
            await noticed.Json(await noticed.Send("/tv/state", new { notice = "Starting next episode…" }, tv: true), check);
            check((await noticed.Json(await noticed.Send("/api/state", token: noticeToken), check)).GetProperty("notice").GetString() == "Starting next episode…", "a polling phone sees the current notice");
            noticeNow = noticeNow.AddSeconds(7);
            check((await noticed.Json(await noticed.Send("/api/state", token: noticeToken), check)).GetProperty("notice").GetString() == "", "an expired notice is not replayed");
        }
        var now = DateTimeOffset.UtcNow;
        var store = new FakeStore();
        string token, secondToken;
        using (var first = new DirectFixture(clock: () => now, store: store))
        {
            token = await first.Pair(check);
            check(store.Records.Count == 1 && store.Records[0].Token == token && store.Records[0].Name == "Test phone", "approval saves the session record");
            check(store.Records[0].Id.Length > 0 && store.Records[0].Id != token, "a remembered phone gets an id that is not its token");
        }
        using (var second = new DirectFixture(clock: () => now, store: store))
        {
            check((await second.Json(await second.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "a stored session survives a restart");
            check((await second.Send("/api/state", token: token)).IsSuccessStatusCode, "the stored token still authorizes");
            secondToken = await second.Pair(check, "Second phone");
            check(secondToken != token, "a second pairing issues a new token");
            check(store.Records.Count == 2 && store.Records.Any(r => r.Token == token) && store.Records.Any(r => r.Token == secondToken), "a second pairing keeps the first record");
            check((await second.Send("/api/state", token: token)).IsSuccessStatusCode, "the first phone still authorizes after a second pairing");
            var status = await second.Json(await second.Send("/tv/status", tv: true), check);
            var listed = status.GetProperty("phones").EnumerateArray().ToArray();
            check(listed.Length == 2 && listed.Any(p => p.GetProperty("name").GetString() == "Test phone") && listed.Any(p => p.GetProperty("name").GetString() == "Second phone"), "status lists every remembered phone");
            check(listed.All(p => p.GetProperty("connected").GetBoolean()), "a phone that just authenticated is connected");

            store.Saves = 0;
            now = now.AddHours(2);
            await second.Json(await second.Send("/api/state", token: token), check);
            check(store.Saves == 1 && store.Records.Single(r => r.Token == token).LastUsed == now.ToUnixTimeMilliseconds(), "a used session slides its expiry");
            store.Saves = 0;
            now = now.AddMinutes(30);
            await second.Json(await second.Send("/api/state", token: token), check);
            check(store.Saves == 0, "touch writes are throttled to one per hour");

            now = now.AddSeconds(31);
            await second.Json(await second.Send("/api/state", token: secondToken), check);
            var presence = await second.Json(await second.Send("/tv/status", tv: true), check);
            var idle = presence.GetProperty("phones").EnumerateArray().Single(p => p.GetProperty("name").GetString() == "Test phone");
            check(!idle.GetProperty("connected").GetBoolean() && idle.GetProperty("lastSeen").ValueKind == JsonValueKind.Number, "an idle phone is offline but still listed");

            string firstId = store.Records.Single(r => r.Token == token).Id;
            check((await second.Send("/tv/disconnect", new { id = firstId }, tv: true)).IsSuccessStatusCode, "the TV forgets one remembered phone");
            check((await second.Send("/api/state", token: token)).StatusCode == HttpStatusCode.Unauthorized, "a forgotten phone loses access");
            check((await second.Send("/api/state", token: secondToken)).IsSuccessStatusCode, "forgetting one phone keeps the other");
            check(store.Records.Count == 1 && store.Records[0].Token == secondToken, "forgetting one phone updates the store");
            var remaining = await second.Json(await second.Send("/tv/status", tv: true), check);
            check(remaining.GetProperty("phones").GetArrayLength() == 1, "status drops only the forgotten phone");
        }

        now = DateTimeOffset.UtcNow;
        store.Clear();
        using (var ages = new DirectFixture(clock: () => now, store: store))
        {
            string aged = await ages.Pair(check, "Aged phone");
            string active = await ages.Pair(check, "Active phone");
            now = now.AddDays(10);
            await ages.Json(await ages.Send("/api/state", token: active), check);
            now = now.AddDays(21);
            check((await ages.Send("/api/state", token: aged)).StatusCode == HttpStatusCode.Unauthorized, "one phone can expire while another stays usable");
            check((await ages.Send("/api/state", token: active)).IsSuccessStatusCode, "the touched phone outlives the idle one");
            var alive = await ages.Json(await ages.Send("/tv/status", tv: true), check);
            check(alive.GetProperty("phones").GetArrayLength() == 1, "an expired phone leaves the remembered list");
            check(store.Records.Count == 1 && store.Records[0].Token == active, "an expired phone is removed from the store");
        }

        now = DateTimeOffset.UtcNow;
        store.Clear();
        using (var paused = new DirectFixture(clock: () => now, store: store))
        {
            token = await paused.Pair(check);
            paused.Server.SetActive(false);
            check((await paused.Send("/api/state", token: token)).StatusCode == HttpStatusCode.ServiceUnavailable, "a paused app answers 503 for a valid token");
            check((await paused.Send("/api/state", token: "wrong")).StatusCode == HttpStatusCode.Unauthorized, "a wrong token is still 401 while paused");
            var sleeping = await paused.Json(await paused.Send("/tv/status", tv: true), check);
            check(sleeping.GetProperty("phones").GetArrayLength() == 1, "pausing the app keeps the remembered phone");
            check((await paused.Send("/api/disconnect", new { }, token)).IsSuccessStatusCode, "a paused app honors Disconnect");
            check(store.Records.Count == 0, "revoke clears the stored record");
        }

        now = DateTimeOffset.UtcNow;
        store.Clear();
        using (var cap = new DirectFixture(clock: () => now, store: store))
        {
            for (int index = 0; index < 8; index++)
                await cap.Pair(check, $"Phone {index + 1}");
            check(store.Records.Count == 8, "the host remembers eight phones");
            var blocked = await cap.Send("/tv/pairing", new { }, tv: true);
            check(blocked.StatusCode == HttpStatusCode.Conflict, "the TV refuses a new pairing at the limit");
            var blockedBody = JsonDocument.Parse(await blocked.Content.ReadAsStringAsync()).RootElement;
            check(blockedBody.GetProperty("error").GetString() == "phone-limit" && blockedBody.GetProperty("message").GetString()!.Length > 0, "the TV explains the phone limit");
            var current = await cap.Json(await cap.Send("/tv/status", tv: true), check);
            string code = current.GetProperty("pairing").GetProperty("url").GetString()!.Split("#pair=")[1];
            var denied = await cap.Send("/api/pair", new { code, name = "Ninth phone" });
            check(denied.StatusCode == HttpStatusCode.Conflict, "the ninth phone is refused");
            var deniedBody = JsonDocument.Parse(await denied.Content.ReadAsStringAsync()).RootElement;
            check(deniedBody.GetProperty("error").GetString() == "phone-limit", "the phone limit has a clear error");
            string firstId = current.GetProperty("phones")[0].GetProperty("id").GetString()!;
            check((await cap.Send("/tv/disconnect", new { id = firstId }, tv: true)).IsSuccessStatusCode, "a phone can be forgotten at the limit");
            check((await cap.Send("/api/pair", new { code, name = "Ninth phone" })).IsSuccessStatusCode, "pairing works again after forgetting one");
        }

        now = DateTimeOffset.UtcNow;
        store.Clear();
        using (var delayed = new DirectFixture(clock: () => now, store: store))
        {
            var (id, requestToken) = await delayed.RequestPairing(check, "Slow phone");
            await delayed.Json(await delayed.Send("/tv/approve", new { id }, tv: true), check);
            // A newer request replaces the pending slot before the slow phone polls.
            await delayed.RequestPairing(check, "Next phone");
            var collected = await delayed.Json(await delayed.Send("/api/pair/" + id, token: requestToken), check);
            check(collected.GetProperty("status").GetString() == "approved", "an issued approval survives a newer request");
            string issuedToken = collected.GetProperty("token").GetString()!;
            check(!string.IsNullOrEmpty(issuedToken) && (await delayed.Send("/api/state", token: issuedToken)).IsSuccessStatusCode, "a delayed phone can still collect and use its token");
            check((await delayed.Send("/api/pair/" + id, token: "wrong")).StatusCode == HttpStatusCode.Unauthorized, "an issued approval still requires its request token");
            var listed = await delayed.Json(await delayed.Send("/tv/status", tv: true), check);
            string phoneId = listed.GetProperty("phones")[0].GetProperty("id").GetString()!;
            await delayed.Send("/tv/disconnect", new { id = phoneId }, tv: true);
            var revoked = await delayed.Json(await delayed.Send("/api/pair/" + id, token: requestToken), check);
            check(revoked.GetProperty("token").ValueKind == JsonValueKind.Null, "a forgotten phone cannot collect a token");
            now = now.AddMinutes(3);
            check((await delayed.Send("/api/pair/" + id, token: requestToken)).StatusCode == HttpStatusCode.Unauthorized, "an issued approval expires with the pairing window");
        }

        var lateNow = DateTimeOffset.UtcNow;
        store.Clear();
        using (var late = new DirectFixture(clock: () => lateNow, store: store))
        {
            var (id, requestToken) = await late.RequestPairing(check, "Late phone");
            await late.Json(await late.Send("/tv/approve", new { id }, tv: true), check);
            lateNow = lateNow.AddMinutes(3);
            var expired = await late.Json(await late.Send("/api/pair/" + id, token: requestToken), check);
            check(expired.GetProperty("status").GetString() == "expired" && expired.GetProperty("token").ValueKind == JsonValueKind.Null, "an approved request expires with its pairing window");
        }

        now = DateTimeOffset.UtcNow;
        store.Clear();
        store.Records = new List<PhoneSessionRecord> { new("bad", "bad", "Phone", long.MaxValue) };
        using (var invalid = new DirectFixture(clock: () => now, store: store))
        {
            check(!(await invalid.Json(await invalid.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "an out-of-range timestamp is ignored");
            check(store.Records.Count == 0, "an out-of-range timestamp is cleared");
        }
        store.Records = new List<PhoneSessionRecord> { new("old", "old-token", "Old phone", now.AddDays(-31).ToUnixTimeMilliseconds()) };
        using (var stale = new DirectFixture(clock: () => now, store: store))
        {
            check(!(await stale.Json(await stale.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "an expired record is not restored");
            check(store.Records.Count == 0, "an expired record is cleared");
        }

        var directory = Path.Combine(Path.GetTempPath(), "phone-session-" + Guid.NewGuid());
        Directory.CreateDirectory(directory);
        try
        {
            string legacy = Path.Combine(directory, "phone-session.json");
            string path = Path.Combine(directory, "phone-sessions.json");
            File.WriteAllText(legacy, "not json");
            check(new JsonPhoneSessionStore(directory).Load().Count == 0, "a corrupt store file is ignored");
            File.WriteAllText(legacy, "{\"Token\":\"abc\",\"Name\":\"Legacy phone\",\"LastUsed\":5}");
            var migrated = new JsonPhoneSessionStore(directory).Load();
            check(migrated.Count == 1 && migrated[0].Token == "abc" && migrated[0].Name == "Legacy phone", "the single-phone store is migrated");
            check(migrated[0].Id.Length > 0 && migrated[0].Id != "abc", "the migrated phone gets a non-secret id");
            check(File.Exists(path) && !File.Exists(legacy), "migration replaces the legacy file");
            File.WriteAllText(path, "{\"Token\":\"x\",\"Name\":\"y\",\"LastUsed\":9223372036854775807}");
            check(new JsonPhoneSessionStore(directory).Load().Count == 0, "a malformed list is ignored");
            File.WriteAllText(path, new string('a', 9000));
            check(new JsonPhoneSessionStore(directory).Load().Count == 0, "an oversized store file is ignored");
            var json = new JsonPhoneSessionStore(directory);
            json.Clear();
            json.Save(new[]
            {
                new PhoneSessionRecord("one", "token-one", "Phone one", 5),
                new PhoneSessionRecord("two", "token-two", "Phone two", 6)
            });
            var loaded = json.Load();
            check(loaded.Count == 2 && loaded[0] == new PhoneSessionRecord("one", "token-one", "Phone one", 5), "the JSON store round-trips every phone");
            json.Clear();
            check(json.Load().Count == 0, "clearing removes the store file");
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
        public List<PhoneSessionRecord> Records = new();
        public int Saves;
        public IReadOnlyList<PhoneSessionRecord> Load() => Records.ToArray();
        public void Save(IReadOnlyList<PhoneSessionRecord> records)
        {
            Records = records.ToList();
            Saves++;
        }
        public void Clear() => Records.Clear();
    }
}
