using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using CineSphere.Direct.Catalog;
using CineSphere.Direct.Host;
using CineSphere.Direct.Remote;

namespace CineSphere.Direct;

// HTTP transport, assets and request deadlines only. Pairing/session state and
// command routing live in RemoteSession; no provider page reaches either.
public sealed class RemoteServer : IDisposable, IHostRemote
{
    private const int BodyLimit = 65536;
    private readonly HttpListener listener = new();
    private readonly SemaphoreSlim slots = new(32);
    private readonly object gate = new();
    private readonly string appDirectory, phoneDirectory;
    private readonly int port;
    private readonly string? advertiseHostOverride;
    private readonly Func<DateTimeOffset> clock;
    private readonly Func<IPAddress[]> addressSource;
    private readonly TimeSpan responseTimeout;
    private readonly ICatalogSource? catalog;
    private readonly CancellationTokenSource shutdown = new();
    private readonly ManualResetEventSlim idle = new(true);
    private readonly RemoteSession session;
    private readonly HashSet<string> allowedHosts = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, (DateTimeOffset Start, int Count)> rates = new(), pairRates = new();
    private string advertiseHost = "127.0.0.1";
    private static readonly TimeSpan AddressRefreshInterval = TimeSpan.FromSeconds(30);
    private bool disposed;
    private int activeRequests;
    private readonly Dictionary<string, int> streams = new();
    private int streamCount;
    private DateTimeOffset addressesRefreshedAt = DateTimeOffset.MinValue;
    private Task? acceptTask;

    private readonly ProviderProgressStore providerProgress;
    private readonly ShowReminderService showReminders;
    private readonly OpenSubtitlesService openSubtitles;
    private JsonElement? library;
    public void SetLibrary(JsonElement value) { lock (gate) library = value.Clone(); }

    public CrashJournal? Diagnostics { get; set; }
    public DashRelay StreamRelay { get; }
    public VidyHlsRelay VidyRelay { get; }

    public RemoteServer(string appDirectory, string phoneDirectory, int port = 9376, string? advertiseHost = null, Func<DateTimeOffset>? clock = null, Func<IPAddress[]>? addresses = null, TimeSpan? responseTimeout = null, ICatalogSource? catalog = null, IPhoneSessionStore? store = null, IDeviceControls? device = null, string? progressDirectory = null, DashRelay? streamRelay = null, VidyHlsRelay? vidyRelay = null)
    {
        providerProgress = new ProviderProgressStore(progressDirectory);
        showReminders = new ShowReminderService(progressDirectory);
        openSubtitles = new OpenSubtitlesService(progressDirectory);
        this.catalog = catalog;
        this.appDirectory = Path.GetFullPath(appDirectory);
        this.phoneDirectory = Path.GetFullPath(phoneDirectory);
        this.port = port;
        this.advertiseHostOverride = advertiseHost;
        this.clock = clock ?? (() => DateTimeOffset.UtcNow);
        StreamRelay = streamRelay ?? new DashRelay(this.clock);
        VidyRelay = vidyRelay ?? new VidyHlsRelay(this.clock);
        this.addressSource = addresses ?? DiscoverAddresses;
        this.responseTimeout = responseTimeout ?? TimeSpan.FromSeconds(5);
        session = new RemoteSession(this.clock, () => $"http://{this.advertiseHost}:{this.port}", store, device);
        session.ProviderProgress = providerProgress.Record;
        RefreshAddresses();
        listener.Prefixes.Add($"http://*:{port}/");
    }
    public void Start() { listener.Start(); acceptTask = AcceptLoop(); }
    public void Dispose()
    {
        lock (gate)
        {
            if (disposed) return;
            disposed = true;
        }
        shutdown.Cancel();
        StreamRelay.Dispose();
        VidyRelay.Dispose();
        session.Dispose();
        showReminders.Dispose();
        openSubtitles.Dispose();
        listener.Close();
        // One shutdown budget shared by the accept loop and active requests.
        var deadline = Stopwatch.StartNew();
        var budget = TimeSpan.FromSeconds(1);
        TimeSpan Remaining() => budget > deadline.Elapsed ? budget - deadline.Elapsed : TimeSpan.Zero;
        try { acceptTask?.Wait(Remaining()); } catch { }
        bool idleReached;
        try { idleReached = idle.Wait(Remaining()); } catch { idleReached = false; }
        // A request that ignored shutdown keeps its synchronization primitives;
        // disposing them underneath its finally block would be worse.
        if (idleReached)
        {
            slots.Dispose();
            shutdown.Dispose();
            idle.Dispose();
        }
    }
    private bool IsFollowing(long id)
    {
        lock(gate)
        {
            if(library.HasValue && library.Value.TryGetProperty("follows",out var values) && values.ValueKind == JsonValueKind.Array)
                foreach(var value in values.EnumerateArray())
                    if(value.TryGetProperty("seriesId",out var series) && series.TryGetInt64(out var number) && number==id && value.TryGetProperty("following",out var followed)) return followed.ValueKind==JsonValueKind.True;
            return false;
        }
    }
    private async Task<object> CatalogRoute(HttpListenerRequest request)
    {
        string? authorization = request.Headers["Authorization"];
        if (!session.IsPaired(authorization))
            throw new RemoteRequestError(401);
        if (session.ExpireIfStale(authorization))
            throw new RemoteRequestError(401);
        if (!session.Active)
            throw new RemoteRequestError(503, new { error = "sleeping" });
        session.Touch(authorization);
        if (request.HttpMethod != "GET")
            throw new RemoteRequestError(405);
        if (request.Url!.AbsolutePath == "/api/catalog/library")
        {
            lock (gate)
            {
                var result = library.HasValue ? JsonNode.Parse(library.Value.GetRawText())! : JsonNode.Parse("{\"saved\":[],\"continuing\":[]}")!;
                var positions = providerProgress.Snapshot().ToDictionary(p => p.Key);
                var list = result["continuing"]!.AsArray();
                for (int i = list.Count - 1; i >= 0; i--)
                {
                    var item = list[i]!;
                    string key = item["key"]?.GetValue<string>() ?? "";
                    if (!positions.TryGetValue(key, out var position)) continue;
                    if (item["updatedAt"] != null && item["updatedAt"]!.GetValue<long>() >= position.UpdatedAt) continue;
                    if (position.Watched) { list.RemoveAt(i); continue; }
                    item["seconds"] = position.Seconds; item["duration"] = position.Duration; item["positionKnown"] = true;
                }
                return result;
            }
        }
        var auth = session.CatalogAuth;
        if (auth == null || auth.Token.Length == 0 || catalog == null)
            throw new RemoteRequestError(409, new { error = "catalog" });
        string path = request.Url!.AbsolutePath;
        var query = request.QueryString;
        try
        {
            if (path == "/api/catalog/trending")
                return new { results = await catalog.TrendingAsync(auth.Token, auth.Language, shutdown.Token).ConfigureAwait(false) };
            if (path == "/api/catalog/search")
            {
                string text = (query["q"] ?? "").Trim();
                if (text.Length is < 1 or > 80)
                    throw new RemoteRequestError(400);
                return new { results = await catalog.SearchAsync(text, auth.Token, auth.Language, shutdown.Token).ConfigureAwait(false) };
            }
            if (path == "/api/catalog/title")
            {
                string type = query["type"] ?? "";
                if (type is not ("movie" or "tv") || !long.TryParse(query["id"], out long id) || id is < 1 or > 1_000_000_000)
                    throw new RemoteRequestError(400);
                var details = await catalog.TitleAsync(type, id, auth.Token, auth.Language, shutdown.Token).ConfigureAwait(false)
                    ?? throw new RemoteRequestError(404);
                return new
                {
                    summary = details.Summary,
                    overview = details.Overview,
                    genres = details.Genres,
                    runtime = details.Runtime,
                    seasons = details.Seasons,
                    following = type == "tv" && IsFollowing(id),
                    progress = ProgressFor(type, id)
                };
            }
            if (path == "/api/catalog/season")
            {
                string type = query["type"] ?? "";
                if (type is not ("movie" or "tv") || !long.TryParse(query["id"], out long id) || id is < 1 or > 1_000_000_000
                    || !int.TryParse(query["season"], out int season) || season is < 1 or > 1000)
                    throw new RemoteRequestError(400);
                var episodes = await catalog.SeasonAsync(type, id, season, auth.Token, auth.Language, shutdown.Token).ConfigureAwait(false);
                return new { episodes };
            }
            throw new RemoteRequestError(404);
        }
        catch (RemoteRequestError) { throw; }
        catch (OperationCanceledException) { throw; }
        catch (Exception) { throw new RemoteRequestError(502, new { error = "catalog-unavailable" }); }
    }
    private Dictionary<string, object> ProgressFor(string type, long id)
    {
        string prefix = type + ":" + id + ":";
        var result = new Dictionary<string, object>();
        foreach (var entry in session.Progress)
            if (entry.Key == type + ":" + id || entry.Key.StartsWith(prefix, StringComparison.Ordinal))
                result[entry.Key] = new { watched = entry.Watched, updatedAt = entry.UpdatedAt };
        foreach (var entry in providerProgress.Snapshot().Where(entry => !session.Progress.Any(p => p.Key == entry.Key && p.UpdatedAt >= entry.UpdatedAt)))
            if (entry.Key == type + ":" + id || entry.Key.StartsWith(prefix, StringComparison.Ordinal))
                result[entry.Key] = new { watched = entry.Watched, updatedAt = entry.UpdatedAt };
        return result;
    }
    public long HostRevision => session.HostRevision;
    public void PublishHostHealth(HostHealth value) => session.PublishHostHealth(value);
    public object HealthSnapshot() => session.HealthSnapshot();
    public void RecordNativeTick() => session.RecordNativeTick();
    public long RecordKeyReceived() => session.RecordKeyReceived();
    public void RecordKeyAcknowledged(long sequence) => session.RecordKeyAcknowledged(sequence);
    public void ReportNativeInput(string value) => session.ReportNativeInput(value);
    public void ReportProviderPage(string value) => session.ReportProviderPage(value);
    public void ReportProviderPlayback(HostPlayback value) => session.ReportProviderPlayback(value);
    public void SetProviderContext(HostProviderContext value) => session.SetProviderContext(value);
    public HostProviderContext? ActivateProviderContext(string launchId) => session.ActivateProviderContext(launchId);
    public void SetCatalogAuth(HostCatalogAuth? value) => session.SetCatalogAuth(value);
    public void SetProgress(IReadOnlyList<HostProgressEntry> value) => session.SetProgress(value);
    public void SetActive(bool value) { if (!value) providerProgress.Flush(); session.SetActive(value); }
    public void SetAppMode() { providerProgress.Flush(); session.SetAppMode(); }
    public void UpdateProviderState(string value) => session.UpdateProviderState(value);
    public bool TryDequeueExit() => session.TryDequeueExit();
    public bool TryDequeueNative(out RemoteCommand command) => session.TryDequeueNative(out command);
    public bool TryDequeueProviderLaunch(out ProviderLaunchRequest launch) => session.TryDequeueProviderLaunch(out launch);
    public bool TryDequeueNext(out ProviderNextTarget target) => session.TryDequeueNext(out target);
    public bool IsLaunchCancelled(string launchId) => session.IsLaunchCancelled(launchId);
    private async Task StreamEvents(HttpListenerContext context)
    {
        // Authenticate before writing headers, so a rejected stream still gets a
        // normal JSON error response from the outer handler.
        string token = session.OpenStream(context.Request.Headers["Authorization"]);
        lock (gate)
        {
            streams.TryGetValue(token, out int count);
            if (count >= 2 || streamCount >= 16) throw new RemoteRequestError(429);
            streams[token] = count + 1;
            streamCount++;
        }
        var response = context.Response;
        try
        {
        response.StatusCode = 200;
        response.ContentType = "text/event-stream; charset=utf-8";
        response.Headers["Cache-Control"] = "no-cache, no-store";
        response.Headers["X-Content-Type-Options"] = "nosniff";
        response.Headers["Referrer-Policy"] = "no-referrer";
        response.SendChunked = true;
        response.KeepAlive = true;
        string last = "";
            await WriteEvent(response.OutputStream, "retry", "1000", shutdown.Token).ConfigureAwait(false);
            while (!shutdown.IsCancellationRequested)
            {
                var (snapshot, version, availability) = session.StreamSnapshot(token);
                if (snapshot == null)
                {
                    await WriteEvent(response.OutputStream, availability == StreamAvailability.Sleeping ? "sleeping" : "revoked", "{}", shutdown.Token).ConfigureAwait(false);
                    break;
                }
                string json = JsonSerializer.Serialize(snapshot, RemoteProtocol.JsonOptions);
                if (json != last)
                {
                    last = json;
                    // Writes wait for the phone, so a slow client applies
                    // backpressure instead of queuing stale snapshots.
                    await WriteEvent(response.OutputStream, "state", json, shutdown.Token).ConfigureAwait(false);
                }
                bool changed;
                try
                {
                    changed = await session.WaitForChangeAsync(version, 15000, shutdown.Token).ConfigureAwait(false);
                }
                catch (OperationCanceledException) { break; }
                if (!changed)
                    await WriteEvent(response.OutputStream, "ping", "{}", shutdown.Token).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException) { }
        catch (HttpListenerException) { }
        catch (IOException) { }
        catch (ObjectDisposedException) { }
        finally
        {
            lock (gate)
            {
                streamCount--;
                if (streams[token] == 1) streams.Remove(token);
                else streams[token]--;
            }
            try { response.Close(); } catch { }
        }
    }
    internal static async Task WriteEvent(Stream output, string name, string data, CancellationToken token)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token);
        deadline.CancelAfter(TimeSpan.FromSeconds(5));
        byte[] payload = Encoding.UTF8.GetBytes($"event: {name}\ndata: {data}\n\n");
        await output.WriteAsync(payload, 0, payload.Length, deadline.Token).ConfigureAwait(false);
        await output.FlushAsync(deadline.Token).ConfigureAwait(false);
    }
    private static IPAddress[] DiscoverAddresses() => NetworkInterface.GetAllNetworkInterfaces().Where(n => n.OperationalStatus == OperationalStatus.Up)
        .SelectMany(n => n.GetIPProperties().UnicastAddresses).Select(a => a.Address)
        .Where(a => a.AddressFamily == AddressFamily.InterNetwork).ToArray();
    private void RefreshAddresses()
    {
        var addresses = addressSource();
        string selected = addresses.FirstOrDefault(a => !IPAddress.IsLoopback(a))?.ToString() ?? "127.0.0.1";
        lock (gate)
        {
            allowedHosts.Clear();
            foreach (var address in addresses) allowedHosts.Add(address.ToString());
            allowedHosts.Add("127.0.0.1");
            allowedHosts.Add("localhost");
            advertiseHost = advertiseHostOverride ?? selected;
            allowedHosts.Add(advertiseHost);
            addressesRefreshedAt = clock();
        }
    }
    private void RefreshAddressesIfStale()
    {
        bool stale;
        lock (gate) stale = clock() - addressesRefreshedAt >= AddressRefreshInterval;
        if (stale) RefreshAddresses();
    }
    private async Task AcceptLoop()
    {
        while (!disposed)
        {
            HttpListenerContext context;
            try { context = await listener.GetContextAsync().ConfigureAwait(false); }
            catch (Exception) when (disposed || !listener.IsListening) { return; }
            if (!await slots.WaitAsync(0).ConfigureAwait(false)) { await Error(context, 503).ConfigureAwait(false); continue; }
            _ = ProcessBounded(context);
        }
    }
    private async Task ProcessBounded(HttpListenerContext context)
    {
        Interlocked.Increment(ref activeRequests);
        idle.Reset();
        try { await Process(context).ConfigureAwait(false); }
        finally
        {
            slots.Release();
            if (Interlocked.Decrement(ref activeRequests) == 0) idle.Set();
        }
    }
    private async Task Process(HttpListenerContext context)
    {
        try
        {
            var request = context.Request;
            var path = request.Url!.AbsolutePath;
            bool tv = path.StartsWith("/tv/", StringComparison.Ordinal);
            ValidateSource(request, tv);
            RateLimit(request, path, tv);
            if (path.StartsWith("/tv/vidy/", StringComparison.Ordinal))
            {
                await VidyRelay.Handle(context, shutdown.Token).ConfigureAwait(false);
                return;
            }
            if (path.StartsWith("/tv/stream/", StringComparison.Ordinal))
            {
                await StreamRelay.Handle(context, shutdown.Token).ConfigureAwait(false);
                return;
            }
            if (path.StartsWith("/api/", StringComparison.Ordinal) || tv)
            {
                JsonElement body = default;
                if (request.HttpMethod == "POST")
                {
                    if (request.ContentLength64 > BodyLimit) throw new RemoteRequestError(413);
                    using var bytes = new MemoryStream();
                    var buffer = new byte[2048]; int count;
                    using var timeout = CancellationTokenSource.CreateLinkedTokenSource(shutdown.Token);
                    timeout.CancelAfter(TimeSpan.FromSeconds(5));
                    while ((count = await request.InputStream.ReadAsync(buffer.AsMemory(), timeout.Token).ConfigureAwait(false)) > 0)
                    {
                        if (bytes.Length + count > BodyLimit) throw new RemoteRequestError(413);
                        bytes.Write(buffer, 0, count);
                    }
                    if (bytes.Length > 0) { using var document = JsonDocument.Parse(bytes.ToArray()); body = document.RootElement.Clone(); }
                    if (body.ValueKind != JsonValueKind.Object) throw new RemoteRequestError(400);
                }
                else if (request.HttpMethod != "GET") throw new RemoteRequestError(405);
                if (path == "/api/events" && request.HttpMethod == "GET")
                {
                    await StreamEvents(context).ConfigureAwait(false);
                    return;
                }
                // Discover LAN addresses before entering the session lock. Pairing
                // always re-enumerates; status refreshes on a short TTL so a DHCP
                // change updates the displayed QR without enumerating on every poll.
                if (path == "/tv/status" && request.HttpMethod == "GET")
                    RefreshAddressesIfStale();
                if (path == "/tv/pairing" && request.HttpMethod == "POST")
                    RefreshAddresses();
                if (path == "/api/diagnostics")
                {
                    // Apply the same pairing, expiry, active-session and touch rules as state.
                    session.Route("GET", "/api/state", default, request.Headers["Authorization"]);
                    if (request.HttpMethod != "GET") throw new RemoteRequestError(405);
                    await Respond(context, 200, JsonSerializer.SerializeToUtf8Bytes(Diagnostics?.PhoneSnapshot() ?? new { available = false }, RemoteProtocol.JsonOptions), "application/json").ConfigureAwait(false);
                    return;
                }
                if (tv && path.StartsWith("/tv/opensubtitles/", StringComparison.Ordinal))
                {
                    string operation = path.Substring("/tv/opensubtitles/".Length);
                    if (request.HttpMethod != (operation == "status" ? "GET" : "POST")) throw new RemoteRequestError(405);
                    var subtitles = await openSubtitles.Route(operation, body).ConfigureAwait(false);
                    await Respond(context, 200, JsonSerializer.SerializeToUtf8Bytes(subtitles, RemoteProtocol.JsonOptions), "application/json").ConfigureAwait(false);
                    return;
                }
                object result = tv && path.StartsWith("/tv/reminders/", StringComparison.Ordinal)
                    ? await showReminders.Route(path, body).ConfigureAwait(false)
                    : path.StartsWith("/api/catalog/", StringComparison.Ordinal)
                    ? await CatalogRoute(request).ConfigureAwait(false)
                    : path == "/tv/provider-progress" && request.HttpMethod == "GET"
                        ? providerProgress.Snapshot()
                    : path == "/tv/diagnostics"
                        ? Diagnostics?.Snapshot() ?? new { available = false }
                        : path == "/tv/build"
                            ? BuildIdentity()
                            : session.Route(request.HttpMethod, path, body, request.Headers["Authorization"]);
                await Respond(context, 200, JsonSerializer.SerializeToUtf8Bytes(result, RemoteProtocol.JsonOptions), "application/json").ConfigureAwait(false);
            }
            else
            {
                if (request.HttpMethod != "GET" && request.HttpMethod != "HEAD") throw new RemoteRequestError(405);
                await ServeAsset(context, path).ConfigureAwait(false);
            }
        }
        catch (RemoteRequestError ex) { await Error(context, ex.Status, ex.Payload).ConfigureAwait(false); }
        catch (JsonException) { await Error(context, 400).ConfigureAwait(false); }
        catch (OperationCanceledException) { await Error(context, 408).ConfigureAwait(false); }
        catch (Exception) { await Error(context, 500).ConfigureAwait(false); }
    }
    private void RateLimit(HttpListenerRequest request, string path, bool tv)
    {
        lock (gate)
        {
            var address = (tv ? "tv:" : "phone:") + (request.RemoteEndPoint?.Address.ToString() ?? "unknown");
            var now = clock();
            if (rates.TryGetValue(address, out var rate) && now - rate.Start < TimeSpan.FromMinutes(1))
            {
                if (rate.Count >= 1200) throw new RemoteRequestError(429);
                rates[address] = (rate.Start, rate.Count + 1);
            }
            else { if (rates.Count >= 128) rates.Clear(); rates[address] = (now, 1); }
            if (path != "/api/pair") return;
            if (pairRates.TryGetValue(address, out var pairRate) && now - pairRate.Start < TimeSpan.FromMinutes(1))
            {
                // Each real phone has its own LAN address; this bound protects
                // one source from retry storms without blocking a household
                // that pairs several phones in a row.
                if (pairRate.Count >= 20) throw new RemoteRequestError(429);
                pairRates[address] = (pairRate.Start, pairRate.Count + 1);
            }
            else { if (pairRates.Count >= 128) pairRates.Clear(); pairRates[address] = (now, 1); }
        }
    }
    private void ValidateSource(HttpListenerRequest request, bool tv)
    {
        var url = request.Url!;
        lock (gate)
        {
            if (url.Port != port || !allowedHosts.Contains(url.Host)) throw new RemoteRequestError(403);
        }
        string? origin = request.Headers["Origin"];
        if (tv || url.AbsolutePath.StartsWith("/app/", StringComparison.Ordinal))
        {
            if (request.RemoteEndPoint == null || !IPAddress.IsLoopback(request.RemoteEndPoint.Address)) throw new RemoteRequestError(403);
            if (tv && request.Headers["X-CineSphere-TV"] != "1") throw new RemoteRequestError(403);
            if (origin != null && origin != $"http://127.0.0.1:{port}") throw new RemoteRequestError(403);
        }
        else if (origin != null && origin != $"http://{url.Authority}") throw new RemoteRequestError(403);
    }
    private object BuildIdentity()
    {
        try
        {
            string path = Path.Combine(appDirectory, "build-manifest.json");
            if (!File.Exists(path)) return new { available = false };
            using var document = JsonDocument.Parse(File.ReadAllBytes(path));
            return new { available = true, manifest = document.RootElement.Clone() };
        }
        catch (JsonException)
        {
            return new { available = false };
        }
    }
    private async Task ServeAsset(HttpListenerContext context, string path)
    {
        bool app = path.StartsWith("/app/", StringComparison.Ordinal);
        string root = app ? appDirectory : phoneDirectory;
        string relative = app ? Uri.UnescapeDataString(path.Substring(5)) : path == "/" ? "index.html" : path.TrimStart('/');
        if (relative.Length == 0) relative = "index.html";
        if (!app && relative != "index.html" && !relative.StartsWith("assets/", StringComparison.Ordinal)) throw new RemoteRequestError(404);
        if (relative.Contains('\\') || relative.Split('/').Any(s => s is "." or "..")) throw new RemoteRequestError(404);
        string file = Path.GetFullPath(Path.Combine(root, relative));
        if (!file.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal) || !File.Exists(file)) throw new RemoteRequestError(404);
        for (string? part = file; part != root && part != null; part = Path.GetDirectoryName(part))
            if ((File.GetAttributes(part) & FileAttributes.ReparsePoint) != 0) throw new RemoteRequestError(404);
        byte[] content = await File.ReadAllBytesAsync(file).ConfigureAwait(false);
        if (app && relative == "index.html")
        {
            string html = Encoding.UTF8.GetString(content);
            string marker = "<meta name=\"cinesphere-direct\" content=\"1\">";
            html = html.Contains("</head>") ? html.Replace("</head>", marker + "</head>") : marker + html;
            content = Encoding.UTF8.GetBytes(html);
        }
        string type = Path.GetExtension(file).ToLowerInvariant() switch { ".html" => "text/html; charset=utf-8", ".js" => "text/javascript; charset=utf-8", ".css" => "text/css; charset=utf-8", ".json" => "application/json", ".svg" => "image/svg+xml", ".png" => "image/png", ".jpg" or ".jpeg" => "image/jpeg", ".webp" => "image/webp", ".woff2" => "font/woff2", _ => "application/octet-stream" };
        await Respond(context, 200, content, type).ConfigureAwait(false);
    }
    private async Task Respond(HttpListenerContext context, int status, byte[] content, string type)
    {
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(shutdown.Token);
            timeout.CancelAfter(responseTimeout);
            var response = context.Response;
            response.StatusCode = status;
            response.ContentType = type;
            response.Headers["Cache-Control"] = "no-store";
            response.Headers["X-Content-Type-Options"] = "nosniff";
            response.Headers["Referrer-Policy"] = "no-referrer";
            response.ContentLength64 = content.Length;
            if (context.Request.HttpMethod != "HEAD")
                await response.OutputStream.WriteAsync(content, 0, content.Length, timeout.Token).ConfigureAwait(false);
            response.Close();
        }
        catch (Exception) { context.Response.Abort(); }
    }
    private Task Error(HttpListenerContext context, int status, object? payload = null) =>
        Respond(context, status, JsonSerializer.SerializeToUtf8Bytes(payload ?? new { error = "request rejected" }, RemoteProtocol.JsonOptions), "application/json");
}
