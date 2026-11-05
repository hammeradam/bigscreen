using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using CineSphere.Cursor;
using CineSphere.Direct.Host;

namespace CineSphere.Direct.Remote;

// Owns pairing, routing state and command queues. HTTP, assets and deadlines
// belong to RemoteServer; no provider page receives this state directly.
public sealed class RemoteSession : IDisposable
{
    private readonly object gate = new();
    private readonly Func<DateTimeOffset> clock;
    private readonly Func<string> origin;
    private readonly IPhoneSessionStore? store;
    private readonly IDeviceControls device;
    private long lastTouched;
    private static readonly TimeSpan SessionLifetime = TimeSpan.FromDays(30);
    private const long MaxUnixMilliseconds = 253_402_300_799_999;
    private static readonly TimeSpan TouchInterval = TimeSpan.FromHours(1);
    private readonly Queue<RemoteCommand> appCommands = new(), nativeCommands = new();
    private readonly Queue<ProviderLaunchRequest> launches = new();
    // One pending wake is enough: a stream always reads the newest snapshot, so
    // changes that arrive while it is writing collapse into the next read.
    private readonly SemaphoreSlim changed = new(0, 1);
    private readonly HashSet<string> cancelledLaunches = new(StringComparer.Ordinal);
    private readonly Queue<string> cancelledOrder = new();
    private bool active = true, disposed, exitRequested;
    private string mode = "app", title = "CineSphere", phoneName = "";
    private string? challenge, sessionToken;
    private DateTimeOffset expiresAt;
    private Pending? pending;
    private object[] fields = Array.Empty<object>();
    private HashSet<string> fieldIds = new();
    private object? playback;
    private HostNowPlaying? appNowPlaying;
    // The provider context is published before the provider navigates. It is
    // held in a pending slot until the matching launch activates it.
    private HostProviderContext? pendingContext, activeContext;
    // A provider next press is a single slot: the target is resolved once on
    // accept, so a repeated press before the host drains it is idempotent.
    private ProviderNextTarget? nextRequested;
    private string activeLaunchId = "";
    private HostCatalogAuth? catalogAuth;
    private IReadOnlyList<HostProgressEntry> progressEntries = Array.Empty<HostProgressEntry>();
    private string notice = "";
    private long sequence;
    private string nativeInput = "", providerPage = "";
    private DateTimeOffset? nativeTickAt, appHeartbeatAt, keyAt, keyAckAt;
    private long keysReceived, lastAcknowledgedKey;
    private HostHealth? hostHealth;

    private sealed class Pending
    {
        public string Id = "", Name = "", Code = "", Token = "", Status = "pending";
        public DateTimeOffset Expires;
    }

    public RemoteSession(Func<DateTimeOffset>? clock = null, Func<string>? origin = null, IPhoneSessionStore? store = null, IDeviceControls? device = null)
    {
        this.clock = clock ?? (() => DateTimeOffset.UtcNow);
        this.origin = origin ?? (() => "http://127.0.0.1:9376");
        this.store = store;
        this.device = device ?? new UnavailableDeviceControls();
        var record = store?.Load();
        if (record != null && record.LastUsed is >= 0 and <= MaxUnixMilliseconds
            && this.clock() - DateTimeOffset.FromUnixTimeMilliseconds(record.LastUsed) <= SessionLifetime)
        {
            sessionToken = record.Token;
            phoneName = record.Name;
            lastTouched = record.LastUsed;
        }
        else if (record != null)
        {
            store!.Clear();
        }
    }
    public long HostRevision { get { lock (gate) return hostHealth?.Generation ?? 0; } }
    public void PublishHostHealth(HostHealth value)
    {
        lock (gate)
        {
            long previous = hostHealth?.Generation ?? long.MinValue;
            if (previous != value.Generation)
            {
                // A command accepted for an older host transition must never
                // be replayed into the new screen.
                appCommands.Clear();
                nativeCommands.Clear();
                launches.Clear();
            }
            hostHealth = value;
            Pulse();
        }
    }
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
    public void ReportNativeInput(string value) { lock (gate) nativeInput = RemoteProtocol.Limit(value, 512); }
    public void ReportProviderPage(string value) { lock (gate) providerPage = RemoteProtocol.Limit(value, 1024); }
    public void ReportProviderPlayback(HostPlayback value)
    {
        lock (gate)
        {
            if (mode != "provider")
                return;
            playback = value.Present
                ? new { playing = value.Playing, time = Math.Max(0, value.Time), duration = Math.Max(0, value.Duration), muted = value.Muted }
                : null;
            Pulse();
        }
    }
    public void SetProviderContext(HostProviderContext value)
    {
        lock (gate)
        {
            pendingContext = value;
            // A message can arrive after the launch already opened the provider.
            if (mode == "provider" && value.LaunchId == activeLaunchId)
            {
                activeContext = value;
                pendingContext = null;
            }
            Pulse();
        }
    }
    public void ActivateProviderContext(string launchId)
    {
        lock (gate)
        {
            activeLaunchId = launchId;
            if (pendingContext != null && pendingContext.LaunchId == launchId)
            {
                activeContext = pendingContext;
                pendingContext = null;
            }
            else
            {
                // The pending context was published for a launch that is not
                // opening; discard it so a later activation cannot revive it.
                activeContext = null;
                pendingContext = null;
            }
            Pulse();
        }
    }
    public void SetActive(bool value)
    {
        lock (gate)
        {
            active = value;
            if (!value)
            {
                if (pending?.Status == "pending") pending.Status = "rejected";
                challenge = null;
                appCommands.Clear();
                nativeCommands.Clear();
                launches.Clear();
                exitRequested = false;
                mode = "app";
                title = "CineSphere";
                playback = null;
                appNowPlaying = null;
                pendingContext = null;
                activeContext = null;
                nextRequested = null;
                activeLaunchId = "";
            }
            Pulse();
        }
    }
    public void SetAppMode() { lock (gate) { mode = "app"; title = "CineSphere"; nativeCommands.Clear(); launches.Clear(); playback = null; appNowPlaying = null; pendingContext = null; activeContext = null; nextRequested = null; activeLaunchId = ""; Pulse(); } }
    public bool IsAuthorized(string? authorization) { lock (gate) return active && sessionToken != null && Bearer(authorization, sessionToken); }
    public bool IsPaired(string? authorization) { lock (gate) return sessionToken != null && Bearer(authorization, sessionToken); }
    public bool Active { get { lock (gate) return active; } }
    public bool ExpireIfStale()
    {
        lock (gate)
        {
            if (sessionToken == null)
                return false;
            long now = clock().ToUnixTimeMilliseconds();
            if (now - lastTouched <= SessionLifetime.TotalMilliseconds)
                return false;
            Revoke();
            return true;
        }
    }
    public void Touch()
    {
        lock (gate)
        {
            if (sessionToken == null || !active)
                return;
            long now = clock().ToUnixTimeMilliseconds();
            if (now - lastTouched > SessionLifetime.TotalMilliseconds)
                return;
            if (now - lastTouched < TouchInterval.TotalMilliseconds)
                return;
            lastTouched = now;
            store?.Save(new PhoneSessionRecord(sessionToken, phoneName, now));
        }
    }
    public HostCatalogAuth? CatalogAuth { get { lock (gate) return catalogAuth; } }
    public IReadOnlyList<HostProgressEntry> Progress { get { lock (gate) return progressEntries; } }
    public void SetCatalogAuth(HostCatalogAuth? value) { lock (gate) catalogAuth = value; }
    public void SetProgress(IReadOnlyList<HostProgressEntry> value) { lock (gate) progressEntries = value; }
    public void UpdateProviderState(string value)
    {
        lock (gate)
        {
            mode = "provider";
            challenge = null;
            if (pending?.Status == "pending") pending.Status = "rejected";
            title = RemoteProtocol.Limit(value, 200);
            appCommands.Clear();
            fields = Array.Empty<object>();
            fieldIds.Clear();
            playback = null;
            nextRequested = null;
            Pulse();
        }
    }
    public bool TryDequeueExit() { lock (gate) { bool requested = exitRequested; exitRequested = false; return requested; } }
    public bool TryDequeueNative(out RemoteCommand command)
    {
        lock (gate)
        {
            while (nativeCommands.Count > 0)
            {
                var next = nativeCommands.Dequeue();
                if (!RemoteProtocol.IsFresh(next.HostRevision, next.AcceptedAt, Revision(), clock())) continue;
                command = next;
                return true;
            }
            command = null!;
            return false;
        }
    }
    // The target carries no revision or timestamp of its own, so it is kept
    // valid by the clearing paths (SetAppMode, SetActive(false), Revoke,
    // UpdateProviderState, Dispose) rather than by an IsFresh check here.
    public bool TryDequeueNext(out ProviderNextTarget target)
    {
        lock (gate)
        {
            if (nextRequested == null)
            {
                target = null!;
                return false;
            }
            target = nextRequested;
            nextRequested = null;
            return true;
        }
    }
    public bool TryDequeueProviderLaunch(out ProviderLaunchRequest launch)
    {
        lock (gate)
        {
            while (launches.Count > 0)
            {
                var next = launches.Dequeue();
                if (cancelledLaunches.Contains(next.LaunchId)) continue;
                if (!RemoteProtocol.IsFresh(next.HostRevision, next.AcceptedAt, Revision(), clock())) continue;
                launch = next;
                return true;
            }
            launch = null!;
            return false;
        }
    }
    public bool IsLaunchCancelled(string launchId) { lock (gate) return cancelledLaunches.Contains(launchId); }
    public object Route(string verb, string path, JsonElement body, string? authorization)
    {
        lock (gate)
        {
            if (disposed) throw new RemoteRequestError(503);
            Expire();
            return path.StartsWith("/tv/", StringComparison.Ordinal)
                ? RouteTv(verb, path, body)
                : RouteApi(verb, path, body, authorization);
        }
    }
    private object RouteTv(string verb, string path, JsonElement body)
    {
        if (verb == "GET" && path == "/tv/status") return Status();
        if (verb == "GET" && path == "/tv/commands")
        {
            var commands = TakeAppCommands();
            return new { commands, paired = sessionToken != null && active, hostRevision = Revision(), protocolVersion = RemoteProtocol.Version };
        }
        if (verb != "POST") throw new RemoteRequestError(404);
        if (path == "/tv/pairing")
        {
            if (!active || mode != "app") throw new RemoteRequestError(409);
            Revoke();
            pending = null;
            challenge = Secret();
            expiresAt = clock().AddMinutes(2);
            return Status();
        }
        if (path is "/tv/approve" or "/tv/reject")
        {
            if (!active || pending == null || pending.Status != "pending" || RemoteProtocol.Str(body, "id") != pending.Id) throw new RemoteRequestError(409);
            pending.Status = path == "/tv/approve" ? "approved" : "rejected";
            if (pending.Status == "approved")
            {
                sessionToken = Secret();
                phoneName = pending.Name;
                lastTouched = clock().ToUnixTimeMilliseconds();
                store?.Save(new PhoneSessionRecord(sessionToken, phoneName, lastTouched));
            }
            challenge = null;
            return Status();
        }
        if (path == "/tv/exit") { exitRequested = true; return new { accepted = true }; }
        if (path == "/tv/disconnect") { Revoke(); return Status(); }
        if (path == "/tv/state") { UpdateAppState(body); return new { accepted = true }; }
        if (path == "/tv/provider") return EnqueueLaunch(body);
        if (path == "/tv/provider/cancel") return CancelLaunch(body);
        throw new RemoteRequestError(404);
    }
    private object RouteApi(string verb, string path, JsonElement body, string? authorization)
    {
        if (verb == "POST" && path == "/api/pair")
        {
            if (!active || mode != "app" || challenge == null || RemoteProtocol.Str(body, "code") != challenge) throw new RemoteRequestError(401);
            if (pending?.Status == "pending") throw new RemoteRequestError(409);
            string name = RemoteProtocol.Str(body, "name").Trim();
            if (name.Length == 0 || name.Length > 80) throw new RemoteRequestError(400);
            pending = new Pending { Id = Secret(), Token = Secret(), Name = name, Code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString(), Expires = expiresAt };
            return new { requestId = pending.Id, requestToken = pending.Token, confirmationCode = pending.Code };
        }
        if (verb == "GET" && path.StartsWith("/api/pair/", StringComparison.Ordinal))
        {
            if (pending == null || path.Substring(10) != pending.Id || !Bearer(authorization, pending.Token)) throw new RemoteRequestError(401);
            // A disconnected or replaced approved session never yields a new token.
            return new { status = pending.Status, token = pending.Status == "approved" ? sessionToken : null };
        }
        if (sessionToken == null || !Bearer(authorization, sessionToken)) throw new RemoteRequestError(401);
        if (ExpireIfStale()) throw new RemoteRequestError(401);
        if (!active && path != "/api/disconnect") throw new RemoteRequestError(503, new { error = "sleeping" });
        Touch();
        if (verb == "GET" && path == "/api/state")
        {
            return StateSnapshot();
        }
        if (verb == "POST" && path == "/api/disconnect") { Revoke(); return new { accepted = true }; }
        if (verb == "POST" && path == "/api/command")
        {
            if (!RemoteProtocol.HasRevision(body)) throw RemoteProtocol.Reconnect();
            long revision = RemoteProtocol.Revision(body);
            if (revision != Revision()) throw RemoteProtocol.StaleRevision(Revision());
            RemoteCommand command = body.Deserialize<RemoteCommand>(RemoteProtocol.JsonOptions) ?? throw new RemoteRequestError(400);
            RemoteProtocol.ValidateCommand(command, mode, fieldIds);
            if (command.Type is "volume" or "power")
            {
                try
                {
                    if (command.Type == "volume")
                        device.AdjustVolume(command.Action!);
                    else if (!device.PowerAvailable)
                        throw new DeviceControlException("Power off is not available on this TV.");
                    else
                        device.PowerOff();
                }
                catch (Exception ex)
                {
                    throw new RemoteRequestError(409, new
                    {
                        error = "device",
                        message = ex is DeviceControlException ? ex.Message : "The TV could not apply that control."
                    });
                }
                command.Id = ++sequence;
                command.HostRevision = Revision();
                command.AcceptedAt = clock().ToUnixTimeMilliseconds();
                Pulse();
                return new
                {
                    id = command.Id,
                    accepted = true,
                    hostRevision = command.HostRevision,
                    acceptedAt = command.AcceptedAt,
                    volume = command.Type == "volume" ? device.Volume() : null
                };
            }
            if (command.Type == "next" && mode == "provider")
            {
                // The provider player cannot advance on its own: resolve the
                // active context's next episode and hand it to the host.
                if (activeContext?.NextSeason is not int season || activeContext.NextEpisode is not int episode)
                    throw new RemoteRequestError(409, new { error = "no-next" });
                nextRequested = new ProviderNextTarget(activeContext.TitleType, activeContext.TitleId, season, episode);
                notice = "Starting next episode…";
                command.Id = ++sequence;
                command.HostRevision = Revision();
                command.AcceptedAt = clock().ToUnixTimeMilliseconds();
                Pulse();
                return new { id = command.Id, accepted = true, hostRevision = command.HostRevision, acceptedAt = command.AcceptedAt };
            }
            var queue = mode == "provider" ? nativeCommands : appCommands;
            if (queue.Count >= RemoteProtocol.QueueLimit) throw new RemoteRequestError(429);
            command.Id = ++sequence;
            command.HostRevision = Revision();
            command.AcceptedAt = clock().ToUnixTimeMilliseconds();
            queue.Enqueue(command);
            return new { id = command.Id, accepted = true, hostRevision = command.HostRevision, acceptedAt = command.AcceptedAt };
        }
        throw new RemoteRequestError(404);
    }
    private object DeviceSnapshot()
    {
        DeviceVolume? volume;
        try
        {
            volume = device.Volume();
        }
        catch
        {
            volume = null;
        }
        return new { volume, canPowerOff = device.PowerAvailable };
    }
    // The stream endpoint authenticates once, then keeps the token it was opened
    // with so a revoke or replacement ends the old connection even if the phone
    // still reports the previous bearer.
    public string OpenStream(string? authorization)
    {
        lock (gate)
        {
            if (disposed) throw new RemoteRequestError(503);
            Expire();
            if (sessionToken == null || !Bearer(authorization, sessionToken)) throw new RemoteRequestError(401);
            if (ExpireIfStale()) throw new RemoteRequestError(401);
            if (!active) throw new RemoteRequestError(503, new { error = "sleeping" });
            Touch();
            return sessionToken;
        }
    }
    public bool StreamStillValid(string token) { lock (gate) return active && sessionToken == token; }
    public object? StreamSnapshot(string token)
    {
        lock (gate)
        {
            if (!active || sessionToken != token) return null;
            return StateSnapshot();
        }
    }
    public Task<bool> WaitForChangeAsync(int milliseconds, CancellationToken token) =>
        changed.WaitAsync(milliseconds, token);
    private object StateSnapshot()
    {
        string pendingNotice = notice;
        notice = "";
        return new { protocolVersion = RemoteProtocol.Version, hostRevision = Revision(), mode, title, fields, playback, nowPlaying = mode == "provider" ? activeContext?.NowPlaying : appNowPlaying, device = DeviceSnapshot(), notice = pendingNotice };
    }
    private void Pulse()
    {
        if (changed.CurrentCount == 0) changed.Release();
    }
    private RemoteCommand[] TakeAppCommands()
    {
        var result = new List<RemoteCommand>();
        while (appCommands.Count > 0)
        {
            var command = appCommands.Dequeue();
            if (RemoteProtocol.IsFresh(command.HostRevision, command.AcceptedAt, Revision(), clock()))
                result.Add(command);
        }
        return result.ToArray();
    }
    private object EnqueueLaunch(JsonElement body)
    {
        if (!active) throw new RemoteRequestError(400);
        if (!RemoteProtocol.HasRevision(body)) throw RemoteProtocol.Reconnect();
        long revision = RemoteProtocol.Revision(body);
        if (revision != Revision()) throw RemoteProtocol.StaleRevision(Revision());
        string launchId = RemoteProtocol.Str(body, "launchId");
        if (!RemoteProtocol.ValidLaunchId(launchId)) throw new RemoteRequestError(400);
        if (cancelledLaunches.Contains(launchId)) throw new RemoteRequestError(409, new { error = "cancelled", launchId });
        string url = RemoteProtocol.Str(body, "url");
        if (!CursorPolicy.Allowed(url)) throw new RemoteRequestError(400);
        if (launches.Count >= RemoteProtocol.LaunchLimit) throw new RemoteRequestError(429);
        var launch = new ProviderLaunchRequest
        {
            LaunchId = launchId,
            Url = url,
            HostRevision = revision,
            AcceptedAt = clock().ToUnixTimeMilliseconds()
        };
        launches.Enqueue(launch);
        return new { accepted = true, launchId, hostRevision = revision, acceptedAt = launch.AcceptedAt };
    }
    private object CancelLaunch(JsonElement body)
    {
        string launchId = RemoteProtocol.Str(body, "launchId");
        if (!RemoteProtocol.ValidLaunchId(launchId)) throw new RemoteRequestError(400);
        if (cancelledLaunches.Add(launchId))
        {
            cancelledOrder.Enqueue(launchId);
            while (cancelledOrder.Count > 32) cancelledLaunches.Remove(cancelledOrder.Dequeue());
        }
        var kept = new List<ProviderLaunchRequest>();
        while (launches.Count > 0)
        {
            var launch = launches.Dequeue();
            if (launch.LaunchId != launchId) kept.Add(launch);
        }
        foreach (var launch in kept) launches.Enqueue(launch);
        // Cancelling a launch also discards the context published for it; an
        // already-active context belongs to a provider that is still open.
        if (pendingContext?.LaunchId == launchId) pendingContext = null;
        return new { cancelled = true, launchId, hostRevision = Revision() };
    }
    private void Revoke()
    {
        sessionToken = challenge = null;
        phoneName = "";
        if (pending != null) pending.Status = "rejected";
        appCommands.Clear();
        nativeCommands.Clear();
        launches.Clear();
        exitRequested = false;
        nextRequested = null;
        store?.Clear();
        Pulse();
    }
    private void Expire()
    {
        if (challenge != null && clock() >= expiresAt) challenge = null;
        if (pending?.Status == "pending" && clock() >= pending.Expires) pending.Status = "expired";
    }
    private object Status() => new
    {
        protocolVersion = RemoteProtocol.Version,
        hostRevision = Revision(),
        pairing = challenge == null ? null : new { url = origin() + "/#pair=" + challenge, expiresAt = expiresAt.ToUnixTimeMilliseconds() },
        pending = pending?.Status == "pending" ? new { id = pending.Id, name = pending.Name, code = pending.Code } : null,
        paired = sessionToken != null,
        nativeInput,
        providerPage,
        health = HealthSnapshot(),
        phoneName,
        mode
    };
    private void UpdateAppState(JsonElement body)
    {
        string nextTitle = RemoteProtocol.Limit(RemoteProtocol.Str(body, "title"), 200);
        string nextNotice = RemoteProtocol.Limit(RemoteProtocol.Str(body, "notice"), 200);
        var nextFields = new List<object>();
        var ids = new HashSet<string>();
        if (body.TryGetProperty("fields", out var values))
        {
            if (values.ValueKind != JsonValueKind.Array || values.GetArrayLength() > 64) throw new RemoteRequestError(400);
            foreach (var field in values.EnumerateArray())
            {
                string id = RemoteProtocol.Str(field, "id"), label = RemoteProtocol.Str(field, "label"), type = RemoteProtocol.Str(field, "type");
                if (id.Length == 0 || id.Length > 100 || label.Length > 200 || !ids.Add(id)) throw new RemoteRequestError(400);
                if (type is not ("text" or "password" or "email" or "url" or "search" or "number" or "tel")) type = "text";
                nextFields.Add(new { id, label, type });
            }
        }
        object? nextPlayback = null;
        if (body.TryGetProperty("playback", out var p) && p.ValueKind == JsonValueKind.Object)
            nextPlayback = new { playing = RemoteProtocol.Bool(p, "playing"), time = RemoteProtocol.Number(p, "time"), duration = RemoteProtocol.Number(p, "duration"), muted = RemoteProtocol.Bool(p, "muted") };
        // A delayed app heartbeat must not switch the native provider back into app mode.
        if (mode == "app")
        {
            HostNowPlaying? nextNowPlaying = null;
            if (body.TryGetProperty("nowPlaying", out var nowPlaying) && nowPlaying.ValueKind != JsonValueKind.Null)
                nextNowPlaying = RemoteProtocol.TryNowPlaying(nowPlaying, out var parsed) ? parsed : throw new RemoteRequestError(400);
            appHeartbeatAt = clock();
            title = nextTitle;
            fields = nextFields.ToArray();
            fieldIds = ids;
            playback = nextPlayback;
            appNowPlaying = nextNowPlaying;
            if (nextNotice.Length > 0) notice = nextNotice;
            Pulse();
        }
    }
    private long Revision() => hostHealth?.Generation ?? 0;
    private long? AgeMs(DateTimeOffset? at) => at.HasValue ? Math.Max(0, (long)(clock() - at.Value).TotalMilliseconds) : null;
    private static bool Bearer(string? authorization, string token)
    {
        string supplied = authorization ?? "";
        return CryptographicOperations.FixedTimeEquals(System.Text.Encoding.UTF8.GetBytes(supplied), System.Text.Encoding.UTF8.GetBytes("Bearer " + token));
    }
    private static string Secret() => Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
    public void Dispose()
    {
        lock (gate)
        {
            // Shutdown keeps the remembered record: only an explicit revoke
            // forgets the phone.
            disposed = true;
            sessionToken = challenge = null;
            phoneName = "";
            if (pending != null) pending.Status = "rejected";
            appCommands.Clear();
            nativeCommands.Clear();
            launches.Clear();
            exitRequested = false;
            appNowPlaying = null;
            pendingContext = null;
            activeContext = null;
            nextRequested = null;
            activeLaunchId = "";
            Pulse();
        }
    }
}
