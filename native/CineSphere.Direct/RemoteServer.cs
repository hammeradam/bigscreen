using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using CineSphere.Cursor;
using CineSphere.Direct.Host;

namespace CineSphere.Direct;

public sealed class RemoteCommand
{
    public long Id { get; set; }
    public string Type { get; set; } = "";
    public string? Key { get; set; }
    public string? FieldId { get; set; }
    public string? Text { get; set; }
    public double Delta { get; set; }
    public double Dx { get; set; }
    public double Dy { get; set; }
}

// A single process owns pairing, application commands, and native-provider commands.
// No provider page is given access to this listener or to the bearer session.
public sealed class RemoteServer : IDisposable, IHostRemote
{
    private const int BodyLimit = 65536, QueueLimit = 128;
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly HttpListener listener = new();
    private readonly SemaphoreSlim slots = new(32);
    private readonly object gate = new();
    private readonly string appDirectory, phoneDirectory, advertiseHost;
    private readonly int port;
    private readonly Func<DateTimeOffset> clock;
    private readonly HashSet<string> allowedHosts = new(StringComparer.OrdinalIgnoreCase);
    private readonly Queue<RemoteCommand> appCommands = new(), nativeCommands = new();
    private readonly Queue<string> launches = new();
    private readonly Dictionary<string, (DateTimeOffset Start, int Count)> rates = new();
    private readonly Dictionary<string, (DateTimeOffset Start, int Count)> pairRates = new();
    private bool active = true, disposed, exitRequested;
    private string mode = "app", title = "CineSphere", phoneName = "";
    private string? challenge, sessionToken;
    private DateTimeOffset expiresAt;
    private Pending? pending;
    private object[] fields = Array.Empty<object>();
    private HashSet<string> fieldIds = new();
    private object? playback;
    private long sequence;
    private string nativeInput = "", providerPage = "";
    private DateTimeOffset? nativeTickAt, appHeartbeatAt, keyAt, keyAckAt;
    private long keysReceived, lastAcknowledgedKey;
    private HostHealth? hostHealth;
    public void PublishHostHealth(HostHealth value) { lock (gate) hostHealth = value; }
    public CrashJournal? Diagnostics { get; set; }
    public object HealthSnapshot()
    {
        lock (gate) return new
        {
            active,
            host = hostHealth,
            nativeTickAgeMs = AgeMs(nativeTickAt),
            appHeartbeatAgeMs = AgeMs(appHeartbeatAt),
            lastKeyAgeMs = AgeMs(keyAt),
            lastKeyAckAgeMs = AgeMs(keyAckAt),
            keysReceived,
            lastAcknowledgedKey
        };
    }
    public void RecordNativeTick() { lock (gate) nativeTickAt = clock(); }
    public long RecordKeyReceived() { lock (gate) { keyAt = clock(); return ++keysReceived; } }
    public void RecordKeyAcknowledged(long sequence)
    {
        lock (gate)
        {
            keyAckAt = clock();
            lastAcknowledgedKey = Math.Max(lastAcknowledgedKey, sequence);
        }
    }
    private long? AgeMs(DateTimeOffset? at) => at.HasValue ? Math.Max(0, (long)(clock() - at.Value).TotalMilliseconds) : null;
    public void ReportNativeInput(string value) { lock (gate) nativeInput = Limit(value, 512); }
    public void ReportProviderPage(string value) { lock (gate) providerPage = Limit(value, 1024); }
    private sealed class Pending
    {
        public string Id = "", Name = "", Code = "", Token = "", Status = "pending";
        public DateTimeOffset Expires;
    }
    private sealed class RequestError : Exception
    {
        public readonly int Status;
        public RequestError(int status) { Status = status; }
    }

    public RemoteServer(string appDirectory, string phoneDirectory, int port = 9376, string? advertiseHost = null, Func<DateTimeOffset>? clock = null)
    {
        this.appDirectory = Path.GetFullPath(appDirectory);
        this.phoneDirectory = Path.GetFullPath(phoneDirectory);
        this.port = port;
        this.clock = clock ?? (() => DateTimeOffset.UtcNow);
        var addresses = NetworkInterface.GetAllNetworkInterfaces().Where(n => n.OperationalStatus == OperationalStatus.Up)
            .SelectMany(n => n.GetIPProperties().UnicastAddresses).Select(a => a.Address)
            .Where(a => a.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork).ToArray();
        this.advertiseHost = advertiseHost ?? addresses.FirstOrDefault(a => !IPAddress.IsLoopback(a))?.ToString() ?? "127.0.0.1";
        foreach (var address in addresses) allowedHosts.Add(address.ToString());
        allowedHosts.Add("127.0.0.1"); allowedHosts.Add("localhost"); allowedHosts.Add(this.advertiseHost);
        listener.Prefixes.Add($"http://*:{port}/");
    }
    public void Start() { listener.Start(); _ = AcceptLoop(); }
    public void Dispose() { lock (gate) { disposed = true; Revoke(); } listener.Close(); }
    public void SetActive(bool value) { lock (gate) { active = value; if (!value) { Revoke(); mode = "app"; } } }
    public void SetAppMode() { lock (gate) { mode = "app"; title = "CineSphere"; nativeCommands.Clear(); launches.Clear(); } }
    public void UpdateProviderState(string value) { lock (gate) { mode = "provider"; challenge = null; if (pending?.Status == "pending") pending.Status = "rejected"; title = Limit(value, 200); appCommands.Clear(); fields = Array.Empty<object>(); fieldIds.Clear(); playback = null; } }
    public bool TryDequeueExit() { lock (gate) { bool requested = exitRequested; exitRequested = false; return requested; } }
    public bool TryDequeueNative(out RemoteCommand command) { lock (gate) { if (nativeCommands.Count > 0) { command = nativeCommands.Dequeue(); return true; } command = null!; return false; } }
    public bool TryDequeueProviderLaunch(out string url) { lock (gate) { if (launches.Count > 0) { url = launches.Dequeue(); return true; } url = ""; return false; } }
    private void Revoke()
    {
        sessionToken = challenge = null; phoneName = "";
        if (pending != null) pending.Status = "rejected";
        appCommands.Clear(); nativeCommands.Clear(); launches.Clear(); exitRequested = false;
    }
    private void Expire()
    {
        if (challenge != null && clock() >= expiresAt) challenge = null;
        if (pending?.Status == "pending" && clock() >= pending.Expires) pending.Status = "expired";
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
        try { await Process(context).ConfigureAwait(false); }
        finally { slots.Release(); }
    }
    private async Task Process(HttpListenerContext context)
    {
        try
        {
            var request = context.Request;
            var path = request.Url!.AbsolutePath;
            bool tv = path.StartsWith("/tv/", StringComparison.Ordinal);
            ValidateSource(request, tv);
            lock (gate)
            {
                var address = (tv ? "tv:" : "phone:") + (request.RemoteEndPoint?.Address.ToString() ?? "unknown");
                var now = clock();
                if (rates.TryGetValue(address, out var rate) && now - rate.Start < TimeSpan.FromMinutes(1))
                {
                    if (rate.Count >= 1200) throw new RequestError(429);
                    rates[address] = (rate.Start, rate.Count + 1);
                }
                else { if (rates.Count >= 128) rates.Clear(); rates[address] = (now, 1); }
                if (path == "/api/pair")
                {
                    if (pairRates.TryGetValue(address, out var pairRate) && now - pairRate.Start < TimeSpan.FromMinutes(1))
                    {
                        if (pairRate.Count >= 10) throw new RequestError(429);
                        pairRates[address] = (pairRate.Start, pairRate.Count + 1);
                    }
                    else { if (pairRates.Count >= 128) pairRates.Clear(); pairRates[address] = (now, 1); }
                }
            }
            if (path.StartsWith("/api/", StringComparison.Ordinal) || tv)
            {
                JsonElement body = default;
                if (request.HttpMethod == "POST")
                {
                    if (request.ContentLength64 > BodyLimit) throw new RequestError(413);
                    using var bytes = new MemoryStream();
                    var buffer = new byte[2048]; int count;
                    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
                    while ((count = await request.InputStream.ReadAsync(buffer.AsMemory(), timeout.Token).ConfigureAwait(false)) > 0)
                    {
                        if (bytes.Length + count > BodyLimit) throw new RequestError(413);
                        bytes.Write(buffer, 0, count);
                    }
                    if (bytes.Length > 0) { using var document = JsonDocument.Parse(bytes.ToArray()); body = document.RootElement.Clone(); }
                    if (body.ValueKind != JsonValueKind.Object) throw new RequestError(400);
                }
                else if (request.HttpMethod != "GET") throw new RequestError(405);
                object result;
                lock (gate) { Expire(); result = Route(request, path, body); }
                await Respond(context, 200, JsonSerializer.SerializeToUtf8Bytes(result, JsonOptions), "application/json").ConfigureAwait(false);
            }
            else
            {
                if (request.HttpMethod != "GET" && request.HttpMethod != "HEAD") throw new RequestError(405);
                await ServeAsset(context, path).ConfigureAwait(false);
            }
        }
        catch (RequestError ex) { await Error(context, ex.Status).ConfigureAwait(false); }
        catch (JsonException) { await Error(context, 400).ConfigureAwait(false); }
        catch (OperationCanceledException) { await Error(context, 408).ConfigureAwait(false); }
        catch (Exception) { await Error(context, 500).ConfigureAwait(false); }
    }
    private void ValidateSource(HttpListenerRequest request, bool tv)
    {
        var url = request.Url!;
        if (url.Port != port || !allowedHosts.Contains(url.Host)) throw new RequestError(403);
        string? origin = request.Headers["Origin"];
        if (tv || url.AbsolutePath.StartsWith("/app/", StringComparison.Ordinal))
        {
            if (request.RemoteEndPoint == null || !IPAddress.IsLoopback(request.RemoteEndPoint.Address)) throw new RequestError(403);
            if (tv && request.Headers["X-CineSphere-TV"] != "1") throw new RequestError(403);
            if (origin != null && origin != $"http://127.0.0.1:{port}") throw new RequestError(403);
        }
        else if (origin != null && origin != $"http://{url.Authority}") throw new RequestError(403);
    }
    private object Status() => new
    {
        pairing = challenge == null ? null : new { url = $"http://{advertiseHost}:{port}/#pair={challenge}", expiresAt = expiresAt.ToUnixTimeMilliseconds() },
        pending = pending?.Status == "pending" ? new { id = pending.Id, name = pending.Name, code = pending.Code } : null,
        paired = sessionToken != null,
        nativeInput,
        providerPage,
        health = HealthSnapshot(),
        phoneName,
        mode
    };
    private object Route(HttpListenerRequest request, string path, JsonElement body)
    {
        string verb = request.HttpMethod;
        if (path.StartsWith("/tv/", StringComparison.Ordinal))
        {
            if (verb == "GET" && path == "/tv/status") return Status();
            if (verb == "GET" && path == "/tv/diagnostics") return Diagnostics?.Snapshot() ?? new { available = false };
            if (verb == "GET" && path == "/tv/commands") { var commands = appCommands.ToArray(); appCommands.Clear(); return new { commands, paired = sessionToken != null && active }; }
            if (verb != "POST") throw new RequestError(404);
            if (path == "/tv/pairing")
            {
                if (!active || mode != "app") throw new RequestError(409);
                Revoke(); pending = null; challenge = Secret(); expiresAt = clock().AddMinutes(2); return Status();
            }
            if (path is "/tv/approve" or "/tv/reject")
            {
                if (!active || pending == null || pending.Status != "pending" || Str(body, "id") != pending.Id) throw new RequestError(409);
                pending.Status = path == "/tv/approve" ? "approved" : "rejected";
                if (pending.Status == "approved") { sessionToken = Secret(); phoneName = pending.Name; }
                challenge = null; return Status();
            }
            if (path == "/tv/exit") { exitRequested = true; return new { accepted = true }; }
            if (path == "/tv/disconnect") { Revoke(); return Status(); }
            if (path == "/tv/state") { UpdateAppState(body); return new { accepted = true }; }
            if (path == "/tv/provider")
            {
                string url = Str(body, "url"); if (!active || !CursorPolicy.Allowed(url)) throw new RequestError(400);
                if (launches.Count >= 4) throw new RequestError(429);
                launches.Enqueue(url); return new { accepted = true };
            }
            throw new RequestError(404);
        }
        if (verb == "POST" && path == "/api/pair")
        {
            if (!active || mode != "app" || challenge == null || Str(body, "code") != challenge) throw new RequestError(401);
            if (pending?.Status == "pending") throw new RequestError(409);
            string name = Str(body, "name").Trim(); if (name.Length == 0 || name.Length > 80) throw new RequestError(400);
            pending = new Pending { Id = Secret(), Token = Secret(), Name = name, Code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString(), Expires = expiresAt };
            return new { requestId = pending.Id, requestToken = pending.Token, confirmationCode = pending.Code };
        }
        if (verb == "GET" && path.StartsWith("/api/pair/", StringComparison.Ordinal))
        {
            if (pending == null || path.Substring(10) != pending.Id || !Bearer(request, pending.Token)) throw new RequestError(401);
            // A disconnected or replaced approved session never yields a new token.
            return new { status = pending.Status, token = pending.Status == "approved" ? sessionToken : null };
        }
        if (!active || sessionToken == null || !Bearer(request, sessionToken)) throw new RequestError(401);
        if (verb == "GET" && path == "/api/state") return new { mode, title, fields, playback };
        if (verb == "POST" && path == "/api/disconnect") { Revoke(); return new { accepted = true }; }
        if (verb == "POST" && path == "/api/command")
        {
            RemoteCommand command = body.Deserialize<RemoteCommand>(JsonOptions) ?? throw new RequestError(400);
            ValidateCommand(command);
            var queue = mode == "provider" ? nativeCommands : appCommands;
            if (queue.Count >= QueueLimit) throw new RequestError(429);
            command.Id = ++sequence; queue.Enqueue(command); return new { id = command.Id, accepted = true };
        }
        throw new RequestError(404);
    }
    private void UpdateAppState(JsonElement body)
    {
        string nextTitle = Limit(Str(body, "title"), 200);
        var nextFields = new List<object>(); var ids = new HashSet<string>();
        if (body.TryGetProperty("fields", out var values))
        {
            if (values.ValueKind != JsonValueKind.Array || values.GetArrayLength() > 64) throw new RequestError(400);
            foreach (var field in values.EnumerateArray())
            {
                string id = Str(field, "id"), label = Str(field, "label"), type = Str(field, "type");
                if (id.Length == 0 || id.Length > 100 || label.Length > 200 || !ids.Add(id)) throw new RequestError(400);
                if (type is not ("text" or "password" or "email" or "url" or "search" or "number" or "tel")) type = "text";
                nextFields.Add(new { id, label, type });
            }
        }
        object? nextPlayback = null;
        if (body.TryGetProperty("playback", out var p) && p.ValueKind == JsonValueKind.Object)
        {
            nextPlayback = new { playing = Bool(p, "playing"), time = Number(p, "time"), duration = Number(p, "duration"), muted = Bool(p, "muted") };
        }
        // A delayed app heartbeat must not switch the native provider back into app mode.
        if (mode == "app") { appHeartbeatAt = clock(); title = nextTitle; fields = nextFields.ToArray(); fieldIds = ids; playback = nextPlayback; }
    }
    private void ValidateCommand(RemoteCommand c)
    {
        bool key = c.Type == "key" && c.Key is "ArrowLeft" or "ArrowRight" or "ArrowUp" or "ArrowDown" or "Enter" or "Escape";
        bool valid = mode == "provider"
            ? key || c.Type == "click" || (c.Type == "pointer" && double.IsFinite(c.Dx) && double.IsFinite(c.Dy) && Math.Abs(c.Dx) <= 200 && Math.Abs(c.Dy) <= 200)
            : key || c.Type is "play" or "pause" or "mute" || (c.Type == "seek" && double.IsFinite(c.Delta) && Math.Abs(c.Delta) <= 60) || (c.Type == "text" && c.FieldId != null && fieldIds.Contains(c.FieldId) && c.Text != null && c.Text.Length <= 8192);
        if (!valid) throw new RequestError(400);
        // Drop irrelevant client properties, so secrets cannot hitchhike on navigation commands.
        if (c.Type != "text") { c.Text = null; c.FieldId = null; }
        if (c.Type != "key") c.Key = null;
    }
    private async Task ServeAsset(HttpListenerContext context, string path)
    {
        bool app = path.StartsWith("/app/", StringComparison.Ordinal);
        string root = app ? appDirectory : phoneDirectory;
        string relative = app ? Uri.UnescapeDataString(path.Substring(5)) : path == "/" ? "index.html" : path.TrimStart('/');
        if (relative.Length == 0) relative = "index.html";
        if (!app && relative is not ("index.html" or "remote.js" or "remote.css")) throw new RequestError(404);
        if (relative.Contains('\\') || relative.Split('/').Any(s => s is "." or "..")) throw new RequestError(404);
        string file = Path.GetFullPath(Path.Combine(root, relative));
        if (!file.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal) || !File.Exists(file)) throw new RequestError(404);
        for (string? part = file; part != root && part != null; part = Path.GetDirectoryName(part))
            if ((File.GetAttributes(part) & FileAttributes.ReparsePoint) != 0) throw new RequestError(404);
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
    private static async Task Respond(HttpListenerContext context, int status, byte[] content, string type)
    {
        try
        {
            var response = context.Response; response.StatusCode = status; response.ContentType = type;
            response.Headers["Cache-Control"] = "no-store"; response.Headers["X-Content-Type-Options"] = "nosniff";
            response.Headers["Referrer-Policy"] = "no-referrer";
            response.ContentLength64 = content.Length;
            if (context.Request.HttpMethod != "HEAD") await response.OutputStream.WriteAsync(content, 0, content.Length).ConfigureAwait(false);
            response.Close();
        }
        catch (Exception) { context.Response.Abort(); }
    }
    private static Task Error(HttpListenerContext context, int status) => Respond(context, status, Encoding.UTF8.GetBytes("{\"error\":\"request rejected\"}"), "application/json");
    private static string Str(JsonElement body, string name) => body.ValueKind == JsonValueKind.Object && body.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
    private static bool Bool(JsonElement body, string name) => body.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;
    private static double Number(JsonElement body, string name)
    {
        if (!body.TryGetProperty(name, out var value)) return 0;
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out double result) || !double.IsFinite(result) || result < 0) throw new RequestError(400);
        return result;
    }
    private static string Limit(string text, int length) => text.Length > length ? text.Substring(0, length) : text;
    private static string Secret() => Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
    private static bool Bearer(HttpListenerRequest request, string token)
    {
        string supplied = request.Headers["Authorization"] ?? "";
        return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(supplied), Encoding.UTF8.GetBytes("Bearer " + token));
    }
}
