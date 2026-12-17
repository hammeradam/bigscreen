using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using CineSphere.Direct;
using CineSphere.Direct.Remote;
if (args.FirstOrDefault() == "--serve")
{
    using var host = new RemoteServer(args[1], args[2], args.Length > 3 ? int.Parse(args[3]) : 9376);
    host.Start(); Console.WriteLine("Direct host listening"); await Task.Delay(Timeout.Infinite); return;
}
var directory = Path.Combine(Path.GetTempPath(), "direct-tests-" + Guid.NewGuid());
Directory.CreateDirectory(directory); File.WriteAllText(Path.Combine(directory, "index.html"), "<html><head></head><body>fixture</body></html>");
File.WriteAllText(Path.Combine(directory, "build-manifest.json"), "{\"schema\":1,\"edition\":\"direct\",\"buildId\":\"test-build\",\"commit\":\"test-commit\",\"dirty\":false,\"sourceDigest\":\"s\",\"bundleDigest\":\"b\",\"phoneDigest\":\"p\",\"nativeDigest\":\"n\"}");
var now = DateTimeOffset.UtcNow;
var started = TestServer.Start(port => new RemoteServer(directory, directory, port, "127.0.0.1", () => now));
using var server = started.Server;
var port = started.Port;
using var client = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{port}") };
int checks = 0;
void Check(bool ok, string label) { if (!ok) throw new Exception(label); checks++; }
async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false, string? origin = null, bool revision = true)
{
    if (path == "/api/command" && revision && body != null)
    {
        var node = JsonSerializer.SerializeToNode(body)!.AsObject();
        if (!node.ContainsKey("hostRevision")) node["hostRevision"] = server.HostRevision;
        body = node;
    }
    var request = new HttpRequestMessage(body == null ? HttpMethod.Get : HttpMethod.Post, path);
    if (body != null) request.Content = JsonContent.Create(body);
    if (token != null) request.Headers.Authorization = new("Bearer", token);
    if (tv) request.Headers.Add("X-CineSphere-TV", "1");
    if (origin != null) request.Headers.Add("Origin", origin);
    return await client.SendAsync(request);
}
async Task<JsonElement> Json(HttpResponseMessage response) { Check(response.IsSuccessStatusCode, "HTTP success: " + await response.Content.ReadAsStringAsync()); return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone(); }
try
{
    await TestServerCases.Run(Check);
    LoadingShapeCases.Run(Check);
    await PlaybackDiagnosticsCases.Run(Check);
    await ShowReminderCases.Run(Check);
    await OpenSubtitlesCases.Run(Check);
    Check((int)(await Send("/tv/opensubtitles/status")).StatusCode == 403, "OpenSubtitles status requires trusted TV header");
    Check((await Json(await Send("/tv/opensubtitles/status", tv:true))).GetProperty("configured").GetBoolean() == false, "OpenSubtitles TV route exposes setup status only");
    Check((int)(await Send("/tv/opensubtitles/disconnect", tv:true)).StatusCode == 405, "OpenSubtitles refuses GET mutations");
    Check((int)(await Send("/tv/opensubtitles/configure", new { apiKey="key" }, tv:true, origin:"https://provider.example")).StatusCode == 403, "OpenSubtitles refuses provider-origin credential changes");
    await DashRelayCases.Run(Check);
    await VidyHlsRelayCases.Run(Check);
    VidLinkCaptureCases.Run(Check);
    VidyCaptureCases.Run(Check);
    HostCases.Run(Check);
    StreamHandoffCases.Run(Check);
    ProviderProgressCases.Run(Check);
    await ProviderProgressCases.Integration(Check);
    HostOwnershipCases.Run(Check);
    await JournalCases.Run(Check);
    await ProtocolCases.Run(Check);
    await CatalogCases.Run(Check);
    await SessionCases.Run(Check);
    await DeviceCases.Run(Check);
    await StreamCases.Run(Check);
    var journalDirectory = Path.Combine(directory, "diagnostics");
    using (var journal = new CrashJournal(journalDirectory, server.HealthSnapshot))
    {
        server.Diagnostics = journal;
        for (int i = 0; i < 50; i++) journal.Record("key-stage-" + i);
        await journal.FlushAsync();
        Check((await Send("/tv/diagnostics")).StatusCode == HttpStatusCode.Forbidden, "persistent diagnostics require TV header");
        var diagnostic = await Json(await Send("/tv/diagnostics", tv: true));
        var current = diagnostic.GetProperty("current");
        Check(current.GetProperty("events").GetArrayLength() == 32, "journal event history is bounded");
        Check(current.GetProperty("events")[31].GetProperty("stage").GetString() == "key-stage-49", "journal retains most recent event");
        Check(current.GetProperty("samples").GetArrayLength() >= 1, "journal samples runtime health and memory");
        Check(diagnostic.GetProperty("writeError").ValueKind == JsonValueKind.Null, "journal persisted successfully");
        server.Diagnostics = null;
    }
    using (var nextRun = new CrashJournal(journalDirectory, server.HealthSnapshot))
    {
        var recovered = JsonSerializer.SerializeToElement(nextRun.Snapshot());
        Check(recovered.GetProperty("previous").GetProperty("events")[31].GetProperty("stage").GetString() == "key-stage-49", "journal survives an application restart");
        await nextRun.FlushAsync();
    }
    using (var thirdRun = new CrashJournal(journalDirectory, server.HealthSnapshot))
    {
        var recovered = JsonSerializer.SerializeToElement(thirdRun.Snapshot());
        Check(!recovered.GetProperty("previous").TryGetProperty("previous", out _), "previous runs never nest on disk");
    }
    File.WriteAllText(Path.Combine(journalDirectory, "freeze-journal.json"), "broken json");
    using (var damaged = new CrashJournal(journalDirectory, server.HealthSnapshot))
    {
        await damaged.FlushAsync();
        var recovered = JsonSerializer.SerializeToElement(damaged.Snapshot());
        Check(recovered.GetProperty("previous").ValueKind == JsonValueKind.Null && recovered.GetProperty("writeError").ValueKind == JsonValueKind.Null, "damaged journal cannot prevent startup or future recording");
    }
    long motionTime = 1000;
    var motion = new CursorMotion(() => motionTime);
    Check(motion.Step("ArrowRight") == (6, 0), "single arrow tap uses a fine six-pixel step");
    motionTime = 1250;
    Check(motion.Step("ArrowRight") == (6, 0), "early repeats keep precision speed");
    motionTime = 1300;
    Check(motion.Step("ArrowRight") == (8, 0), "holding an arrow gradually accelerates");
    motionTime = 1750;
    Check(motion.Step("ArrowRight") == (27, 0), "halfway through the ramp uses an intermediate speed");
    motionTime = 2250;
    Check(motion.Step("ArrowRight") == (48, 0), "a sustained hold reaches fast traversal speed");
    motionTime = 4000;
    Check(motion.Step("ArrowRight") == (48, 0), "long holds stay at the bounded traversal speed");
    Check(motion.Step("ArrowLeft") == (-6, 0), "reversing direction immediately restores precision");
    motionTime = 7000;
    motion.Step("ArrowLeft");
    motion.Reset();
    Check(motion.Step("ArrowLeft") == (-6, 0), "release resets acceleration even for a quick same-direction tap");
    Check(motion.Step("ArrowUp") == (0, -6), "up moves only the vertical coordinate");
    Check(motion.Step("ArrowDown") == (0, 6), "down changes direction at precision speed");
    motion.Reset();
    Check(motion.Step("Enter") == (0, 0), "non-arrow input never moves the cursor");
    long cursorTime = 1000;
    var cursorIdle = new CursorIdle(() => cursorTime);
    cursorIdle.Touch();
    Check(cursorIdle.Visible, "cursor starts visible on entering player");
    cursorTime = 5999;
    Check(cursorIdle.Visible, "cursor stays visible before five idle seconds");
    cursorTime = 6000;
    Check(!cursorIdle.Visible, "cursor hides at five idle seconds");
    cursorTime = 9000;
    Check(!cursorIdle.Visible, "cursor stays hidden without input");
    cursorIdle.Touch();
    Check(cursorIdle.Visible, "new cursor input wakes the hidden cursor");
    cursorTime = 13999;
    Check(cursorIdle.Visible, "new input resets the full idle window");
    cursorTime = 14000;
    Check(!cursorIdle.Visible, "cursor hides again after the reset window");
    Check((await Send("/tv/status")).StatusCode == HttpStatusCode.Forbidden, "TV endpoints need header");
    Check((await Send("/tv/build")).StatusCode == HttpStatusCode.Forbidden, "build identity needs the TV header");
    var buildIdentity = await Json(await Send("/tv/build", tv: true));
    Check(buildIdentity.GetProperty("available").GetBoolean(), "build identity is available");
    Check(buildIdentity.GetProperty("manifest").GetProperty("buildId").GetString() == "test-build", "build identity exposes the packaged build id");
    var freshHealth = (await Json(await Send("/tv/status", tv: true))).GetProperty("health");
    Check(freshHealth.GetProperty("nativeTickAgeMs").ValueKind == JsonValueKind.Null, "no native tick is unknown, not healthy");
    server.RecordNativeTick();
    var keySequence = server.RecordKeyReceived();
    now = now.AddSeconds(2);
    await Json(await Send("/tv/state", new { title = "Browse" }, tv: true));
    var waitingHealth = (await Json(await Send("/tv/status", tv: true))).GetProperty("health");
    Check(waitingHealth.GetProperty("nativeTickAgeMs").GetInt64() == 2000, "native tick staleness uses the server clock");
    Check(waitingHealth.GetProperty("appHeartbeatAgeMs").GetInt64() == 0, "app heartbeat is independent of native tick");
    Check(waitingHealth.GetProperty("keysReceived").GetInt64() == 1 && waitingHealth.GetProperty("lastAcknowledgedKey").GetInt64() == 0, "unanswered input stays visible");
    server.RecordKeyAcknowledged(keySequence);
    server.RecordNativeTick();
    now = now.AddSeconds(3);
    server.RecordNativeTick();
    var stalledHealth = (await Json(await Send("/tv/status", tv: true))).GetProperty("health");
    Check(stalledHealth.GetProperty("nativeTickAgeMs").GetInt64() == 0 && stalledHealth.GetProperty("appHeartbeatAgeMs").GetInt64() == 3000, "live native loop can be distinguished from stalled app heartbeat");
    Check(stalledHealth.GetProperty("lastAcknowledgedKey").GetInt64() == keySequence && stalledHealth.GetProperty("lastKeyAckAgeMs").GetInt64() == 3000, "web evaluation acknowledgement is timestamped");
    Check((await Send("/api/state")).StatusCode == HttpStatusCode.Unauthorized, "phone needs session");
    Check((await Send("/tv/status", tv: true, origin: "https://evil.example")).StatusCode == HttpStatusCode.Forbidden, "foreign TV origin");
    Check((await Send("/api/pair", new { code = "bad", name = "Phone" }, origin: "https://evil.example")).StatusCode == HttpStatusCode.Forbidden, "foreign phone origin");
    var badHost = new HttpRequestMessage(HttpMethod.Get, "/"); badHost.Headers.Host = $"evil.example:{port}";
    Check((await client.SendAsync(badHost)).StatusCode == HttpStatusCode.Forbidden, "unrecognized Host rejected");
    Check((await Send("/app/%2e%2e/RemoteServer.cs")).StatusCode == HttpStatusCode.NotFound, "asset traversal rejected");
    var app = await client.GetStringAsync("/app/"); Check(app.Contains("name=\"cinesphere-direct\""), "app marker injected");
    async Task<(string id, string pending)> Pair()
    {
        var pairing = await Json(await Send("/tv/pairing", new { }, tv: true));
        var challenge = pairing.GetProperty("pairing").GetProperty("url").GetString()!.Split("#pair=")[1];
        var request = await Json(await Send("/api/pair", new { code = challenge, name = "Test phone" }));
        return (request.GetProperty("requestId").GetString()!, request.GetProperty("requestToken").GetString()!);
    }
    var rejected = await Pair(); await Json(await Send("/tv/reject", new { id = rejected.id }, tv: true));
    Check((await Json(await Send("/api/pair/" + rejected.id, token: rejected.pending))).GetProperty("status").GetString() == "rejected", "explicit reject");
    var pair = await Pair();
    Check((await Json(await Send("/api/pair/" + pair.id, token: pair.pending))).GetProperty("status").GetString() == "pending", "approval required");
    await Json(await Send("/tv/approve", new { id = pair.id }, tv: true));
    var approved = await Json(await Send("/api/pair/" + pair.id, token: pair.pending)); var token = approved.GetProperty("token").GetString()!;
    await Json(await Send("/tv/state", new { title = "Settings", fields = new[] { new { id = "secret", label = "API key", type = "password", value = "never disclose" } } }, tv: true));
    Check((await Send("/api/diagnostics")).StatusCode == HttpStatusCode.Unauthorized, "diagnostics require phone authentication");
    Check((await Send("/api/diagnostics", token: token)).StatusCode == HttpStatusCode.OK, "paired phone can read diagnostics");
    using (var phoneJournal = new CrashJournal(Path.Combine(directory, "phone-journal"), () => new { ready = true }))
    {
        phoneJournal.Record("unhandled: private-token");
        server.Diagnostics = phoneJournal;
        var phoneDiagnostics = await Json(await Send("/api/diagnostics", token: token));
        Check(phoneDiagnostics.GetProperty("current").GetProperty("events").GetArrayLength() > 0, "phone API exposes journal events");
        Check(phoneDiagnostics.ToString().Contains("UnhandledException") && !phoneDiagnostics.ToString().Contains("private-token"), "phone API sanitizes native exceptions");
        server.Diagnostics = null;
    }
    Check((await Send("/api/diagnostics", new { }, token)).StatusCode == HttpStatusCode.MethodNotAllowed, "diagnostics are read only");
    var state = await Json(await Send("/api/state", token: token)); Check(!state.ToString().Contains("never disclose"), "state never includes field values");
    Check((await Send("/api/command", new { type = "unknown" }, token)).StatusCode == HttpStatusCode.BadRequest, "unknown commands rejected");
    Check((await Send("/api/command", new { type = "pointer", dx = 1, dy = 1 }, token)).StatusCode == HttpStatusCode.BadRequest, "app rejects native pointer");
    Check((await Send("/api/command", new { type = "text", fieldId = "missing", text = "x" }, token)).StatusCode == HttpStatusCode.BadRequest, "stale field rejected");
    Check((await Send("/tv/provider", new { launchId = "launch-bad", url = "https://example.com/", hostRevision = server.HostRevision }, tv: true)).StatusCode == HttpStatusCode.BadRequest, "provider launch allowlist");
    Check((await Send("/tv/state", new { title = "Settings", playback = new { playing = true, time = "malformed", duration = 10, muted = false } }, tv: true)).StatusCode == HttpStatusCode.BadRequest, "malformed playback numbers rejected");
    var command = await Json(await Send("/api/command", new { type = "text", fieldId = "secret", text = "hello" }, token));
    var commands = await Json(await Send("/tv/commands", tv: true)); Check(commands.GetProperty("commands").GetArrayLength() == 1, "app command queued");
    Check((await Json(await Send("/tv/commands", tv: true))).GetProperty("commands").GetArrayLength() == 0, "app commands drained once");
    await Json(await Send("/tv/provider", new { launchId = "launch-movie-1", url = "https://vidsrc.buzz/embed/movie/1", hostRevision = server.HostRevision }, tv: true));
    Check(server.TryDequeueProviderLaunch(out var launch) && launch.Url.EndsWith("movie/1") && launch.LaunchId == "launch-movie-1", "provider launch queued");
    server.UpdateProviderState("Provider");
    await Json(await Send("/tv/state", new { title = "Delayed app heartbeat" }, tv: true));
    Check((await Json(await Send("/api/state", token: token))).GetProperty("title").GetString() == "Provider", "app heartbeat preserves provider title");
    Check((await Send("/api/command", new { type = "pointer", dx = 201, dy = 0 }, token)).StatusCode == HttpStatusCode.BadRequest, "native pointer bounded");
    await Json(await Send("/api/command", new { type = "click" }, token)); Check(server.TryDequeueNative(out var native) && native.Type == "click", "provider commands routed native");
    Check((await Send("/tv/pairing", new { }, tv: true)).StatusCode == HttpStatusCode.Conflict, "pairing hidden during provider");
    Check((await Send("/api/command", new { type = "text", fieldId = "secret", text = "wrong mode" }, token)).StatusCode == HttpStatusCode.BadRequest, "provider rejects text");
    await Json(await Send("/api/command", new { type = "click" }, token)); server.SetActive(false);
    Check(!server.TryDequeueNative(out _), "hide clears native queue"); Check((await Send("/api/state", token: token)).StatusCode == HttpStatusCode.ServiceUnavailable, "hide keeps the session and answers 503");
    Check((await Send("/api/diagnostics", token: token)).StatusCode == HttpStatusCode.ServiceUnavailable, "sleeping host does not serve phone diagnostics");
    server.SetActive(true); var expired = await Pair(); now = now.AddMinutes(3);
    Check((await Send("/tv/approve", new { id = expired.id }, tv: true)).StatusCode == HttpStatusCode.Conflict, "expired request rejected");
    Check((await Send("/api/command", new { type = "text", text = new string('a', 70000) }, token)).StatusCode == HttpStatusCode.RequestEntityTooLarge, "body bounded before auth");
    server.SetAppMode();
    await Json(await Send("/tv/exit", new { }, tv: true));
    Check(server.TryDequeueExit(), "exit queued by TV"); Check(!server.TryDequeueExit(), "exit drains once");
    now = now.AddMinutes(2);
    var finalPair = await Pair(); await Json(await Send("/tv/approve", new { id = finalPair.id }, tv: true));
    var finalToken = (await Json(await Send("/api/pair/" + finalPair.id, token: finalPair.pending))).GetProperty("token").GetString()!;
    for (int i = 0; i < 128; i++) await Json(await Send("/api/command", new { type = "key", key = "Enter" }, finalToken));
    Check((await Send("/api/command", new { type = "key", key = "Enter" }, finalToken)).StatusCode == HttpStatusCode.TooManyRequests, "queue refuses overflow");
    var fullQueue = (await Json(await Send("/tv/commands", tv: true))).GetProperty("commands");
    Check(fullQueue.GetArrayLength() == 128, "queue preserves all accepted actions");
    long previous = command.GetProperty("id").GetInt64();
    foreach (var item in fullQueue.EnumerateArray()) { Check(item.GetProperty("id").GetInt64() > previous, "IDs monotonic"); previous = item.GetProperty("id").GetInt64(); }
    await Json(await Send("/api/disconnect", new { }, finalToken));
    Check((await Send("/api/state", token: finalToken)).StatusCode == HttpStatusCode.Unauthorized, "phone disconnect revokes bearer");
    Check((await Send("/api/diagnostics", token: finalToken)).StatusCode == HttpStatusCode.Unauthorized, "revoked phone cannot read diagnostics");
    for (int i = 0; i < 19; i++) await Send("/api/pair", new { code = "wrong", name = "Phone" });
    Check((await Send("/api/pair", new { code = "wrong", name = "Phone" })).StatusCode == HttpStatusCode.TooManyRequests, "pair attempts rate limited");
    Console.WriteLine($"PASS {checks} direct HTTP integration checks");
}
finally { Directory.Delete(directory, true); }
