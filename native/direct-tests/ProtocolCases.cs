using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using CineSphere.Direct;
using CineSphere.Direct.Host;
using CineSphere.Direct.Remote;

internal static class ProtocolCases
{
    public static async Task Run(Action<bool, string> check)
    {
        var now = DateTimeOffset.UtcNow;
        string[] addresses = { "10.0.0.5" };
        using (var fixture = new DirectFixture(() => now, () => addresses.Select(IPAddress.Parse).ToArray()))
        {
            var server = fixture.Server;
            async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false) =>
                await fixture.Send(path, body, token, tv);
            async Task<JsonElement> Json(HttpResponseMessage response) => await fixture.Json(response, check);
            async Task<string> Pair() => await fixture.Pair(check, "Protocol phone");

            server.PublishHostHealth(new HostHealth("App", 5, true, 0, 0, false, false));
            var token = await Pair();
            var status = await Json(await Send("/tv/status", tv: true));
            check(status.GetProperty("protocolVersion").GetInt32() == RemoteProtocol.Version, "status advertises the current protocol version");
            check(status.GetProperty("hostRevision").GetInt64() == 5, "status exposes the host revision");
            check(status.GetProperty("pairing").GetProperty("url").GetString()!.Contains("#pair="), "the pairing challenge stays available after approval");
            var state = await Json(await Send("/api/state", token: token));
            check(state.GetProperty("protocolVersion").GetInt32() == RemoteProtocol.Version && state.GetProperty("hostRevision").GetInt64() == 5, "phone state carries protocol and host revision");

            var legacy = await Send("/api/command", new { type = "key", key = "Enter" }, token);
            var legacyBody = JsonDocument.Parse(await legacy.Content.ReadAsStringAsync()).RootElement;
            check(legacy.StatusCode == HttpStatusCode.Conflict && legacyBody.GetProperty("reconnect").GetBoolean(), "an old command protocol receives a reconnect response");
            check((await Json(await Send("/tv/commands", tv: true))).GetProperty("commands").GetArrayLength() == 0, "an old command is never executed");

            check((await Send("/api/command", new { type = "key", key = "Enter", hostRevision = 4 }, token)).StatusCode == HttpStatusCode.Conflict, "a stale host revision is rejected at enqueue");
            var accepted = await Json(await Send("/api/command", new { type = "key", key = "Enter", hostRevision = 5 }, token));
            check(accepted.GetProperty("hostRevision").GetInt64() == 5 && accepted.GetProperty("acceptedAt").GetInt64() == now.ToUnixTimeMilliseconds(), "accepted commands carry revision, id and server time");
            var commands = await Json(await Send("/tv/commands", tv: true));
            check(commands.GetProperty("commands").GetArrayLength() == 1 && commands.GetProperty("commands")[0].GetProperty("id").GetInt64() == accepted.GetProperty("id").GetInt64(), "a valid app command is delivered once");

            var next = await Json(await Send("/api/command", new { type = "next", hostRevision = 5 }, token));
            check(next.GetProperty("accepted").GetBoolean(), "an app-mode next command is accepted");
            var nextCommands = await Json(await Send("/tv/commands", tv: true));
            check(nextCommands.GetProperty("commands").EnumerateArray()
                .Any(c => c.GetProperty("type").GetString() == "next"), "next is delivered to the app");
            await Json(await Send("/api/command", new { type = "next", key = "Enter", hostRevision = 5 }, token));
            var scrubbed = (await Json(await Send("/tv/commands", tv: true))).GetProperty("commands")[0];
            check(scrubbed.GetProperty("type").GetString() == "next" && scrubbed.GetProperty("key").ValueKind == JsonValueKind.Null, "next drops an unrelated key");

            await Json(await Send("/api/command", new { type = "key", key = "ArrowDown", hostRevision = 5 }, token));
            now = now.AddMilliseconds(2001);
            check((await Json(await Send("/tv/commands", tv: true))).GetProperty("commands").GetArrayLength() == 0, "an expired app command is dropped at dequeue");

            await Json(await Send("/api/command", new { type = "key", key = "Enter", hostRevision = 5 }, token));
            server.PublishHostHealth(new HostHealth("ProviderLoading", 6, true, 0, 0, false, false));
            check((await Json(await Send("/tv/commands", tv: true))).GetProperty("commands").GetArrayLength() == 0, "a delayed app Enter cannot cross into a provider transition");

            server.PublishHostHealth(new HostHealth("ProviderActive", 7, true, 0, 0, false, false));
            server.UpdateProviderState("Provider");
            await Json(await Send("/api/command", new { type = "key", key = "Escape", hostRevision = 7 }, token));
            now = now.AddMilliseconds(2001);
            check(!server.TryDequeueNative(out _), "an expired provider command is dropped at dequeue");
            await Json(await Send("/api/command", new { type = "key", key = "Escape", hostRevision = 7 }, token));
            server.PublishHostHealth(new HostHealth("App", 8, true, 0, 0, false, false));
            check(!server.TryDequeueNative(out _), "a delayed provider Back cannot cross back into the app");

            server.SetAppMode();
            now = now.AddSeconds(10);
            var launchBody = new { launchId = "launch-one", url = "https://vidsrc.buzz/embed/movie/1", hostRevision = 8 };
            await Json(await Send("/tv/provider", launchBody, tv: true));
            await Json(await Send("/tv/provider/cancel", new { launchId = "launch-one" }, tv: true));
            check(!server.TryDequeueProviderLaunch(out _), "a cancelled queued launch never opens");
            check((await Send("/tv/provider", launchBody, tv: true)).StatusCode == HttpStatusCode.Conflict, "a cancelled launch id cannot be accepted later");
            await Json(await Send("/tv/provider/cancel", new { launchId = "launch-before-request" }, tv: true));
            check((await Send("/tv/provider", new { launchId = "launch-before-request", url = "https://vidsrc.buzz/embed/movie/2", hostRevision = 8 }, tv: true)).StatusCode == HttpStatusCode.Conflict, "a cancellation that arrives first still wins");
            check((await Send("/tv/provider", new { launchId = "launch-stale", url = "https://vidsrc.buzz/embed/movie/3", hostRevision = 7 }, tv: true)).StatusCode == HttpStatusCode.Conflict, "a launch for a stale revision is rejected");
            await Json(await Send("/tv/provider", new { launchId = "launch-two", url = "https://vidsrc.buzz/embed/movie/4", hostRevision = 8 }, tv: true));
            check(server.TryDequeueProviderLaunch(out var launch) && launch.LaunchId == "launch-two" && launch.Url.EndsWith("movie/4"), "a fresh launch is delivered with its identity");

            addresses = new[] { "10.0.0.6" };
            var reprepared = await Json(await Send("/tv/pairing", new { }, tv: true));
            var pairingUrl = reprepared.GetProperty("pairing").GetProperty("url").GetString()!;
            check(pairingUrl.StartsWith($"http://10.0.0.6:{fixture.Port}/#pair="), "pairing refreshes the advertised LAN address");
            check((await Send("/tv/status", tv: true)).IsSuccessStatusCode, "the loopback origin remains usable after an address change");

            addresses = new[] { "10.0.0.8" };
            now = now.AddSeconds(31);
            var staleHost = new HttpRequestMessage(HttpMethod.Get, "/tv/status");
            staleHost.Headers.Add("X-CineSphere-TV", "1");
            staleHost.Headers.Host = $"10.0.0.8:{fixture.Port}";
            check((await fixture.Client.SendAsync(staleHost)).StatusCode == HttpStatusCode.Forbidden, "a renewed LAN address is rejected before the cache refreshes");
            var refreshedStatus = await Json(await Send("/tv/status", tv: true));
            var refreshedUrl = refreshedStatus.GetProperty("pairing").GetProperty("url").GetString()!;
            check(refreshedUrl.StartsWith($"http://10.0.0.8:{fixture.Port}/#pair="), "status refreshes the advertised LAN address after the cache expires");
            var freshHost = new HttpRequestMessage(HttpMethod.Get, "/tv/status");
            freshHost.Headers.Add("X-CineSphere-TV", "1");
            freshHost.Headers.Host = $"10.0.0.8:{fixture.Port}";
            check((await fixture.Client.SendAsync(freshHost)).IsSuccessStatusCode, "the refreshed LAN address is accepted without re-pairing");
        }
        await AddressRefreshDoesNotBlock(check);
        await ResponseWriteTimeout(check);
        await PositionCommand(check);
        await ProviderPlayback(check);
        await PhoneAssets(check);
        await CastCommand(check);
        await AppNotice(check);
    }

    private static async Task AppNotice(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var server = fixture.Server;
        async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false) =>
            await fixture.Send(path, body, token, tv);
        async Task<JsonElement> Json(HttpResponseMessage response) => await fixture.Json(response, check);
        var token = await fixture.Pair(check);
        await Json(await Send("/tv/state", new { notice = "Cast failed" }, tv: true));
        check((await Json(await Send("/api/state", token: token))).GetProperty("notice").GetString() == "Cast failed", "a cast notice is delivered to the phone");
        check((await Json(await Send("/api/state", token: token))).GetProperty("notice").GetString() == "Cast failed", "another phone can read the same notice");
        server.SetCatalogAuth(new HostCatalogAuth("tmdb-secret", "en-US"));
        var status = await (await Send("/tv/status", tv: true)).Content.ReadAsStringAsync();
        var state = await (await Send("/api/state", token: token)).Content.ReadAsStringAsync();
        check(!status.Contains("tmdb-secret") && !state.Contains("tmdb-secret"), "the catalog token is never exposed");
    }

    private static async Task CastCommand(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var server = fixture.Server;
        async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false) =>
            await fixture.Send(path, body, token, tv);
        async Task<JsonElement> Json(HttpResponseMessage response) => await fixture.Json(response, check);
        var token = await fixture.Pair(check);
        long revision = (await Json(await Send("/tv/status", tv: true))).GetProperty("hostRevision").GetInt64();
        async Task<HttpStatusCode> Post(object body) => (await Send("/api/command", body, token)).StatusCode;

        check(await Post(new { type = "cast", action = "play", titleType = "movie", titleId = 550, hostRevision = revision }) == HttpStatusCode.OK, "app mode accepts a movie cast");
        check(await Post(new { type = "cast", action = "play", titleType = "tv", titleId = 1399, season = 2, episode = 4, hostRevision = revision }) == HttpStatusCode.OK, "app mode accepts a tv cast with an episode");
        check(await Post(new { type = "cast", action = "open", titleType = "tv", titleId = 1399, season = 2, hostRevision = revision }) == HttpStatusCode.OK, "app mode accepts a tv open without an episode");
        check(await Post(new { type = "cast", action = "play", titleType = "tv", titleId = 1399, hostRevision = revision }) == HttpStatusCode.BadRequest, "a tv play without an episode is rejected");
        check(await Post(new { type = "cast", action = "eject", titleType = "movie", titleId = 550, hostRevision = revision }) == HttpStatusCode.BadRequest, "an unknown cast action is rejected");
        check(await Post(new { type = "cast", action = "play", titleType = "movie", titleId = 0, hostRevision = revision }) == HttpStatusCode.BadRequest, "a non-positive title id is rejected");
        check(await Post(new { type = "cast", action = "play", titleType = "tv", titleId = 1, season = 0, episode = 1, hostRevision = revision }) == HttpStatusCode.BadRequest, "a non-positive season is rejected");
        server.UpdateProviderState("Provider");
        check(await Post(new { type = "cast", action = "play", titleType = "movie", titleId = 550, hostRevision = revision }) == HttpStatusCode.OK, "provider mode accepts a replacement cast");
    }

    private static async Task PhoneAssets(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        Directory.CreateDirectory(Path.Combine(fixture.PhoneDirectory, "assets"));
        File.WriteAllText(Path.Combine(fixture.PhoneDirectory, "assets", "app.js"), "console.log('app');");
        File.WriteAllText(Path.Combine(fixture.PhoneDirectory, "notes.txt"), "private");
        async Task<HttpResponseMessage> Send(string path) => await fixture.Send(path);
        check((await Send("/assets/app.js")).StatusCode == HttpStatusCode.OK, "a phone asset under assets is served");
        check((await Send("/assets/%2e%2e/notes.txt")).StatusCode == HttpStatusCode.NotFound, "encoded phone asset traversal is rejected");
        check((await Send("/notes.txt")).StatusCode == HttpStatusCode.NotFound, "arbitrary phone files stay unavailable");
        check((await Send("/remote.js")).StatusCode == HttpStatusCode.NotFound, "the retired phone script is no longer served");
    }

    private static async Task ProviderPlayback(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var server = fixture.Server;
        async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false) =>
            await fixture.Send(path, body, token, tv);
        async Task<JsonElement> Json(HttpResponseMessage response) => await fixture.Json(response, check);
        var token = await fixture.Pair(check);
        long revision = (await Json(await Send("/tv/status", tv: true))).GetProperty("hostRevision").GetInt64();
        server.UpdateProviderState("Provider");

        await Json(await Send("/api/command", new { type = "position", position = 90, hostRevision = revision }, token));
        check(server.TryDequeueNative(out var position) && position.Type == "position" && position.Position == 90, "provider mode accepts an absolute position");
        await Json(await Send("/api/command", new { type = "seek", delta = 10, hostRevision = revision }, token));
        check(server.TryDequeueNative(out var seek) && seek.Type == "seek" && seek.Delta == 10, "provider mode accepts a relative seek");
        await Json(await Send("/api/command", new { type = "play", hostRevision = revision }, token));
        check(server.TryDequeueNative(out var play) && play.Type == "play", "provider mode accepts play");
        await Json(await Send("/api/command", new { type = "pause", hostRevision = revision }, token));
        check(server.TryDequeueNative(out var pause) && pause.Type == "pause", "provider mode accepts pause");
        await Json(await Send("/api/command", new { type = "mute", hostRevision = revision }, token));
        check(server.TryDequeueNative(out var mute) && mute.Type == "mute", "provider mode accepts mute");
        check((await Send("/api/command", new { type = "seek", delta = 61, hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a provider seek beyond the limit is rejected");
        check((await Send("/api/command", new { type = "position", position = -1, hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a provider position below zero is rejected");

        server.ReportProviderPlayback(new HostPlayback(true, true, 12, 100, false));
        var state = await Json(await Send("/api/state", token: token));
        var playback = state.GetProperty("playback");
        check(playback.GetProperty("playing").GetBoolean() && playback.GetProperty("time").GetDouble() == 12 && playback.GetProperty("duration").GetDouble() == 100, "provider playback is exposed to the phone");
        server.ReportProviderPlayback(new HostPlayback(false, false, 0, 0, false));
        check((await Json(await Send("/api/state", token: token))).GetProperty("playback").ValueKind == JsonValueKind.Null, "an absent provider video clears phone playback");
        server.ReportProviderPlayback(new HostPlayback(true, false, 4, 100, false));
        server.SetAppMode();
        check((await Json(await Send("/api/state", token: token))).GetProperty("playback").ValueKind == JsonValueKind.Null, "returning to the app clears provider playback");
    }

    private static async Task PositionCommand(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        var server = fixture.Server;
        async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false) =>
            await fixture.Send(path, body, token, tv);
        async Task<JsonElement> Json(HttpResponseMessage response) => await fixture.Json(response, check);
        var token = await fixture.Pair(check);
        long revision = (await Json(await Send("/tv/status", tv: true))).GetProperty("hostRevision").GetInt64();
        await Json(await Send("/api/command", new { type = "position", position = 120, hostRevision = revision }, token));
        var delivered = await Json(await Send("/tv/commands", tv: true));
        check(delivered.GetProperty("commands")[0].GetProperty("position").GetDouble() == 120, "an absolute playback position is delivered");
        check((await Send("/api/command", new { type = "position", position = -1, hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a negative playback position is rejected");
        check((await Send("/api/command", new { type = "position", position = 86401, hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a playback position beyond the limit is rejected");
        check((await Send("/api/command", new { type = "position", hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a position command without a value is rejected");
    }

    private static async Task AddressRefreshDoesNotBlock(Action<bool, string> check)
    {
        using var entered = new ManualResetEventSlim();
        using var release = new ManualResetEventSlim();
        int slow = 0;
        using var fixture = new DirectFixture(
            addresses: () =>
            {
                if (Volatile.Read(ref slow) == 1)
                {
                    entered.Set();
                    release.Wait(TimeSpan.FromSeconds(5));
                }
                return new[] { IPAddress.Parse("10.0.0.7") };
            },
            clientTimeout: TimeSpan.FromSeconds(2));
        try
        {
            Volatile.Write(ref slow, 1);
            var pairingRequest = new HttpRequestMessage(HttpMethod.Post, "/tv/pairing") { Content = JsonContent.Create(new { }) };
            pairingRequest.Headers.Add("X-CineSphere-TV", "1");
            var pairing = fixture.Client.SendAsync(pairingRequest);
            check(entered.Wait(TimeSpan.FromSeconds(2)), "pairing address discovery starts");
            bool routed;
            try
            {
                var commandsRequest = new HttpRequestMessage(HttpMethod.Get, "/tv/commands");
                commandsRequest.Headers.Add("X-CineSphere-TV", "1");
                routed = (await fixture.Client.SendAsync(commandsRequest)).IsSuccessStatusCode;
            }
            catch { routed = false; }
            check(routed, "command routing is not blocked by address discovery");
            release.Set();
            await pairing;
        }
        finally
        {
            release.Set();
        }
    }

    private static async Task ResponseWriteTimeout(Action<bool, string> check)
    {
        using var fixture = new DirectFixture(
            responseTimeout: TimeSpan.FromMilliseconds(150),
            clientTimeout: TimeSpan.FromSeconds(3),
            advertiseHost: "127.0.0.1");
        Directory.CreateDirectory(Path.Combine(fixture.PhoneDirectory, "assets"));
        File.WriteAllBytes(Path.Combine(fixture.PhoneDirectory, "assets", "large.js"), new byte[8 * 1024 * 1024]);
        try
        {
            using var stalled = new TcpClient { ReceiveBufferSize = 1024 };
            await stalled.ConnectAsync(IPAddress.Loopback, fixture.Port);
            var request = Encoding.ASCII.GetBytes($"GET /assets/large.js HTTP/1.1\r\nHost: 127.0.0.1:{fixture.Port}\r\nConnection: close\r\n\r\n");
            await stalled.GetStream().WriteAsync(request);
            await Task.Delay(600);
            using var probe = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{fixture.Port}"), Timeout = TimeSpan.FromSeconds(3) };
            using var statusRequest = new HttpRequestMessage(HttpMethod.Get, "/tv/status");
            statusRequest.Headers.Add("X-CineSphere-TV", "1");
            var elapsed = Stopwatch.StartNew();
            var response = await probe.SendAsync(statusRequest);
            check(response.IsSuccessStatusCode && elapsed.ElapsedMilliseconds < 2500, "a client that stops reading cannot block later requests");
        }
        finally
        {
            var elapsed = Stopwatch.StartNew();
            fixture.Server.Dispose();
            check(elapsed.ElapsedMilliseconds < 2500, "shutdown preserves its combined budget");
        }
    }
}
