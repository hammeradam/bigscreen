using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CineSphere.Direct;
if (args.FirstOrDefault() == "--serve")
{
    using var host = new RemoteServer(args[1], args[2], args.Length > 3 ? int.Parse(args[3]) : 9376);
    host.Start(); Console.WriteLine("Direct host listening"); await Task.Delay(Timeout.Infinite); return;
}
var directory = Path.Combine(Path.GetTempPath(), "direct-tests-" + Guid.NewGuid());
Directory.CreateDirectory(directory); File.WriteAllText(Path.Combine(directory, "index.html"), "<html><head></head><body>fixture</body></html>");
var port = 19000 + Random.Shared.Next(20000);
var now = DateTimeOffset.UtcNow;
using var server = new RemoteServer(directory, directory, port, "127.0.0.1", () => now);
server.Start();
using var client = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{port}") };
int checks = 0;
void Check(bool ok, string label) { if (!ok) throw new Exception(label); checks++; }
async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false, string? origin = null)
{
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
    long motionTime = 1000;
    var motion = new CursorMotion(() => motionTime);
    Check(motion.Step("ArrowRight") == (6, 0), "single arrow tap uses a fine six-pixel step");
    motionTime = 1299;
    Check(motion.Step("ArrowRight") == (6, 0), "early repeats keep precision speed");
    motionTime = 1300;
    Check(motion.Step("ArrowRight") == (8, 0), "holding an arrow gradually accelerates");
    motionTime = 1900;
    Check(motion.Step("ArrowRight") == (12, 0), "longer hold increases movement gradually");
    motionTime = 4000;
    Check(motion.Step("ArrowRight") == (18, 0), "hold speed is capped below the old 24-pixel jump");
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
    var state = await Json(await Send("/api/state", token: token)); Check(!state.ToString().Contains("never disclose"), "state never includes field values");
    Check((await Send("/api/command", new { type = "unknown" }, token)).StatusCode == HttpStatusCode.BadRequest, "unknown commands rejected");
    Check((await Send("/api/command", new { type = "pointer", dx = 1, dy = 1 }, token)).StatusCode == HttpStatusCode.BadRequest, "app rejects native pointer");
    Check((await Send("/api/command", new { type = "text", fieldId = "missing", text = "x" }, token)).StatusCode == HttpStatusCode.BadRequest, "stale field rejected");
    Check((await Send("/tv/provider", new { url = "https://example.com/" }, tv: true)).StatusCode == HttpStatusCode.BadRequest, "provider launch allowlist");
    Check((await Send("/tv/state", new { title = "Settings", playback = new { playing = true, time = "malformed", duration = 10, muted = false } }, tv: true)).StatusCode == HttpStatusCode.BadRequest, "malformed playback numbers rejected");
    var command = await Json(await Send("/api/command", new { type = "text", fieldId = "secret", text = "hello" }, token));
    var commands = await Json(await Send("/tv/commands", tv: true)); Check(commands.GetProperty("commands").GetArrayLength() == 1, "app command queued");
    Check((await Json(await Send("/tv/commands", tv: true))).GetProperty("commands").GetArrayLength() == 0, "app commands drained once");
    await Json(await Send("/tv/provider", new { url = "https://vidsrc.buzz/embed/movie/1" }, tv: true));
    Check(server.TryDequeueProviderLaunch(out var url) && url.EndsWith("movie/1"), "provider launch queued");
    server.UpdateProviderState("Provider");
    await Json(await Send("/tv/state", new { title = "Delayed app heartbeat" }, tv: true));
    Check((await Json(await Send("/api/state", token: token))).GetProperty("title").GetString() == "Provider", "app heartbeat preserves provider title");
    Check((await Send("/api/command", new { type = "pointer", dx = 201, dy = 0 }, token)).StatusCode == HttpStatusCode.BadRequest, "native pointer bounded");
    await Json(await Send("/api/command", new { type = "click" }, token)); Check(server.TryDequeueNative(out var native) && native.Type == "click", "provider commands routed native");
    Check((await Send("/tv/pairing", new { }, tv: true)).StatusCode == HttpStatusCode.Conflict, "pairing hidden during provider");
    Check((await Send("/api/command", new { type = "text", fieldId = "secret", text = "wrong mode" }, token)).StatusCode == HttpStatusCode.BadRequest, "provider rejects text");
    await Json(await Send("/api/command", new { type = "click" }, token)); server.SetActive(false);
    Check(!server.TryDequeueNative(out _), "hide clears native queue"); Check((await Send("/api/state", token: token)).StatusCode == HttpStatusCode.Unauthorized, "hide revokes session");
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
    for (int i = 0; i < 9; i++) await Send("/api/pair", new { code = "wrong", name = "Phone" });
    Check((await Send("/api/pair", new { code = "wrong", name = "Phone" })).StatusCode == HttpStatusCode.TooManyRequests, "pair attempts rate limited");
    Console.WriteLine($"PASS {checks} direct HTTP integration checks");
}
finally { Directory.Delete(directory, true); }
