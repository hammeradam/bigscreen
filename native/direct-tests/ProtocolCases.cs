using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using CineSphere.Direct;
using CineSphere.Direct.Host;

internal static class ProtocolCases
{
    public static async Task Run(Action<bool, string> check)
    {
        var directory = Path.Combine(Path.GetTempPath(), "protocol-cases-" + Guid.NewGuid());
        var app = Path.Combine(directory, "app");
        var phone = Path.Combine(directory, "phone");
        Directory.CreateDirectory(app);
        Directory.CreateDirectory(phone);
        File.WriteAllText(Path.Combine(app, "index.html"), "<html></html>");
        File.WriteAllText(Path.Combine(phone, "index.html"), "<html></html>");
        var port = 19000 + Random.Shared.Next(20000);
        var now = DateTimeOffset.UtcNow;
        string[] addresses = { "10.0.0.5" };
        using var server = new RemoteServer(app, phone, port, null, () => now, () => addresses.Select(IPAddress.Parse).ToArray());
        server.Start();
        using var client = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{port}") };
        async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false)
        {
            var request = new HttpRequestMessage(body == null ? HttpMethod.Get : HttpMethod.Post, path);
            if (body != null) request.Content = JsonContent.Create(body);
            if (token != null) request.Headers.Authorization = new("Bearer", token);
            if (tv) request.Headers.Add("X-CineSphere-TV", "1");
            return await client.SendAsync(request);
        }
        async Task<JsonElement> Json(HttpResponseMessage response) { check(response.IsSuccessStatusCode, "HTTP success: " + await response.Content.ReadAsStringAsync()); return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone(); }
        async Task<string> Pair()
        {
            var pairing = await Json(await Send("/tv/pairing", new { }, tv: true));
            var challenge = pairing.GetProperty("pairing").GetProperty("url").GetString()!.Split("#pair=")[1];
            var request = await Json(await Send("/api/pair", new { code = challenge, name = "Protocol phone" }));
            var id = request.GetProperty("requestId").GetString()!;
            var pending = request.GetProperty("requestToken").GetString()!;
            await Json(await Send("/tv/approve", new { id }, tv: true));
            return (await Json(await Send("/api/pair/" + id, token: pending))).GetProperty("token").GetString()!;
        }
        try
        {
            server.PublishHostHealth(new HostHealth("App", 5, true, 0, 0, false, false));
            var token = await Pair();
            var status = await Json(await Send("/tv/status", tv: true));
            check(status.GetProperty("protocolVersion").GetInt32() == 2, "status advertises protocol version two");
            check(status.GetProperty("hostRevision").GetInt64() == 5, "status exposes the host revision");
            check(status.GetProperty("pairing").ValueKind == JsonValueKind.Null, "pairing URL is cleared after approval");
            var state = await Json(await Send("/api/state", token: token));
            check(state.GetProperty("protocolVersion").GetInt32() == 2 && state.GetProperty("hostRevision").GetInt64() == 5, "phone state carries protocol and host revision");

            var legacy = await Send("/api/command", new { type = "key", key = "Enter" }, token);
            var legacyBody = JsonDocument.Parse(await legacy.Content.ReadAsStringAsync()).RootElement;
            check(legacy.StatusCode == HttpStatusCode.Conflict && legacyBody.GetProperty("reconnect").GetBoolean(), "an old command protocol receives a reconnect response");
            check((await Json(await Send("/tv/commands", tv: true))).GetProperty("commands").GetArrayLength() == 0, "an old command is never executed");

            check((await Send("/api/command", new { type = "key", key = "Enter", hostRevision = 4 }, token)).StatusCode == HttpStatusCode.Conflict, "a stale host revision is rejected at enqueue");
            var accepted = await Json(await Send("/api/command", new { type = "key", key = "Enter", hostRevision = 5 }, token));
            check(accepted.GetProperty("hostRevision").GetInt64() == 5 && accepted.GetProperty("acceptedAt").GetInt64() == now.ToUnixTimeMilliseconds(), "accepted commands carry revision, id and server time");
            var commands = await Json(await Send("/tv/commands", tv: true));
            check(commands.GetProperty("commands").GetArrayLength() == 1 && commands.GetProperty("commands")[0].GetProperty("id").GetInt64() == accepted.GetProperty("id").GetInt64(), "a valid app command is delivered once");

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
            check(pairingUrl.StartsWith($"http://10.0.0.6:{port}/#pair="), "pairing refreshes the advertised LAN address");
            check((await Send("/tv/status", tv: true)).IsSuccessStatusCode, "the loopback origin remains usable after an address change");
        }
        finally { Directory.Delete(directory, true); }
        await AddressRefreshDoesNotBlock(check);
        await ResponseWriteTimeout(check);
    }

    private static async Task AddressRefreshDoesNotBlock(Action<bool, string> check)
    {
        var directory = Path.Combine(Path.GetTempPath(), "protocol-address-" + Guid.NewGuid());
        var app = Path.Combine(directory, "app");
        var phone = Path.Combine(directory, "phone");
        Directory.CreateDirectory(app);
        Directory.CreateDirectory(phone);
        File.WriteAllText(Path.Combine(app, "index.html"), "<html></html>");
        File.WriteAllText(Path.Combine(phone, "index.html"), "<html></html>");
        var port = 19000 + Random.Shared.Next(20000);
        using var entered = new ManualResetEventSlim();
        using var release = new ManualResetEventSlim();
        int slow = 0;
        using var server = new RemoteServer(app, phone, port, null, null, () =>
        {
            if (Volatile.Read(ref slow) == 1)
            {
                entered.Set();
                release.Wait(TimeSpan.FromSeconds(5));
            }
            return new[] { IPAddress.Parse("10.0.0.7") };
        });
        server.Start();
        try
        {
            Volatile.Write(ref slow, 1);
            using var client = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{port}"), Timeout = TimeSpan.FromSeconds(2) };
            var pairingRequest = new HttpRequestMessage(HttpMethod.Post, "/tv/pairing") { Content = JsonContent.Create(new { }) };
            pairingRequest.Headers.Add("X-CineSphere-TV", "1");
            var pairing = client.SendAsync(pairingRequest);
            check(entered.Wait(TimeSpan.FromSeconds(2)), "pairing address discovery starts");
            bool routed;
            try
            {
                var commandsRequest = new HttpRequestMessage(HttpMethod.Get, "/tv/commands");
                commandsRequest.Headers.Add("X-CineSphere-TV", "1");
                routed = (await client.SendAsync(commandsRequest)).IsSuccessStatusCode;
            }
            catch { routed = false; }
            check(routed, "command routing is not blocked by address discovery");
            release.Set();
            await pairing;
        }
        finally
        {
            release.Set();
            Directory.Delete(directory, true);
        }
    }

    private static async Task ResponseWriteTimeout(Action<bool, string> check)
    {
        var directory = Path.Combine(Path.GetTempPath(), "protocol-output-" + Guid.NewGuid());
        var app = Path.Combine(directory, "app");
        var phone = Path.Combine(directory, "phone");
        Directory.CreateDirectory(app);
        Directory.CreateDirectory(phone);
        File.WriteAllText(Path.Combine(app, "index.html"), "<html></html>");
        File.WriteAllText(Path.Combine(phone, "index.html"), "<html></html>");
        File.WriteAllBytes(Path.Combine(phone, "remote.js"), new byte[8 * 1024 * 1024]);
        var port = 19000 + Random.Shared.Next(20000);
        var server = new RemoteServer(app, phone, port, "127.0.0.1", null, null, TimeSpan.FromMilliseconds(150));
        server.Start();
        try
        {
            using var stalled = new TcpClient { ReceiveBufferSize = 1024 };
            await stalled.ConnectAsync(IPAddress.Loopback, port);
            var request = Encoding.ASCII.GetBytes($"GET /remote.js HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n");
            await stalled.GetStream().WriteAsync(request);
            await Task.Delay(600);
            using var probe = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{port}"), Timeout = TimeSpan.FromSeconds(3) };
            using var statusRequest = new HttpRequestMessage(HttpMethod.Get, "/tv/status");
            statusRequest.Headers.Add("X-CineSphere-TV", "1");
            var elapsed = Stopwatch.StartNew();
            var response = await probe.SendAsync(statusRequest);
            check(response.IsSuccessStatusCode && elapsed.ElapsedMilliseconds < 2500, "a client that stops reading cannot block later requests");
        }
        finally
        {
            var elapsed = Stopwatch.StartNew();
            server.Dispose();
            check(elapsed.ElapsedMilliseconds < 2500, "shutdown preserves its combined budget");
            Directory.Delete(directory, true);
        }
    }
}
