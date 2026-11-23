using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using CineSphere.Cursor;
using CineSphere.Direct.Remote;

namespace CineSphere.Direct.Host;

public sealed class HostController : IDisposable
{
    public const string AppUrl = "http://127.0.0.1:9376/app/index.html";
    public const string ReturnUrl = AppUrl + "?playerReturn=1";
    private readonly IWebSurface surface;
    private readonly IHostChrome chrome;
    private readonly IHostRemote remote;
    private readonly IUiScheduler scheduler;
    private readonly Action<HostTrace> diagnostics;
    private readonly string clickScript;
    private readonly Func<long> clock;
    private readonly DashRelay streamRelay;
    private readonly VidyHlsRelay vidyRelay;
    private readonly PlaybackDiagnosticSession playbackDiagnostics;
    private readonly PressLatch okPress = new();
    private readonly CursorIdle cursorIdle;
    private readonly CursorMotion cursorMotion;
    private readonly List<IDisposable> deferred = new();
    private HostMode mode = HostMode.App;
    private long generation, operation, playbackPollAt;
    private double? pendingResume;
    private bool streamCaptureEnabled;
    private string? streamLaunchId, pendingStream;
    private long pendingStreamAt, streamCoverUntil;
    // The cover's expiry is evaluated once: after that the provider page owns
    // the video again, so a muted provider fallback stays under user control.
    private bool streamCoverExpired;
    // The native cover is raised before the provider loads so no provider pixel
    // is ever visible ahead of it. It is separate from the page-owned overlay.
    private bool providerCoverShown;
    // Captured subtitle text lives only in memory for the current provider
    // session. It is cleared when a provider opens or the host disposes, never
    // journaled, and only the trusted app document may claim it.
    private readonly Dictionary<string, string> capturedSubtitles = new(StringComparer.Ordinal);
    private int capturedSubtitleBytes;
    // Subtitle text is embedded in a JS evaluation, not HTML, so escaping
    // quotes and control characters is sufficient and labels stay readable.
    private static readonly JsonSerializerOptions StreamJson = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private int resumeAttempts;
    private int pendingEvaluations, x, y;
    private bool active = true, videoPending, hardwareVideo, disposed;
    private string? providerUrl, documentUrl;
    private readonly Queue<string> retiredOrder = new();
    private readonly HashSet<string> retiredUrls = new(StringComparer.Ordinal);
    private IDisposable? bannerTimer;
    private long bannerRevision;
    public HostState State => new(mode, generation, active, pendingEvaluations, deferred.Count);
    private bool ProviderMode => mode != HostMode.App;
    private bool Suspended => mode == HostMode.ProviderSuspended;

    public HostController(IWebSurface surface, IHostChrome chrome, IHostRemote remote, IUiScheduler scheduler, string clickScript, Action<HostTrace> diagnostics, Func<long>? clock = null, DashRelay? streamRelay = null, Action<PlaybackDiagnostic>? playbackDiagnostics = null, VidyHlsRelay? vidyRelay = null)
    {
        this.surface = surface;
        this.chrome = chrome;
        this.remote = remote;
        this.scheduler = scheduler;
        this.clickScript = clickScript;
        this.diagnostics = diagnostics;
        this.clock = clock ?? (() => Environment.TickCount64);
        this.streamRelay = streamRelay ?? new DashRelay();
        this.vidyRelay = vidyRelay ?? new VidyHlsRelay();
        this.playbackDiagnostics = new PlaybackDiagnosticSession(playbackDiagnostics);
        cursorIdle = new CursorIdle(this.clock);
        cursorMotion = new CursorMotion(this.clock);
        Publish();
    }
    private void Trace(HostStage stage, long id = 0, string? detail = null) => diagnostics(new(DateTimeOffset.UtcNow, stage, mode, generation, id, detail));
    // Only controlled key identities reach diagnostics; anything else is dropped.
    private static string? KeyDetail(string? key)
    {
        if (key == null || key.Length > 24)
            return null;
        foreach (var c in key)
            if (!((c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')))
                return null;
        return key;
    }
    private void Publish() => remote.PublishHostHealth(new(mode.ToString(), generation, active, pendingEvaluations, deferred.Count, hardwareVideo, videoPending));
    private void Advance(HostMode next, string? url)
    {
        if (providerUrl != null && providerUrl != url && retiredUrls.Add(providerUrl))
        {
            retiredOrder.Enqueue(providerUrl);
            while (retiredOrder.Count > 32)
                retiredUrls.Remove(retiredOrder.Dequeue());
        }
        generation++;
        pendingStream = null;
        streamCaptureEnabled = false;
        streamCoverExpired = false;
        foreach (var ticket in deferred)
            ticket.Dispose();
        deferred.Clear();
        bannerTimer = null;
        bannerRevision++;
        pendingEvaluations = 0;
        videoPending = false;
        playbackPollAt = clock();
        mode = next;
        providerUrl = url;
        Publish();
    }
    private void Evaluate(string script, Action<string?>? complete = null)
    {
        var captured = generation;
        var id = ++operation;
        if (complete != null)
            pendingEvaluations++;
        Trace(HostStage.EvaluateStart, id);
        Publish();
        try
        {
            if (complete == null)
            {
                // Tizen.NUI keeps only the latest result callback delegate and
                // marshals it to a raw native function pointer. Under repeated
                // input that boundary has aborted the process, so evaluations
                // that need no result use the callback-free overload.
                surface.Evaluate(script);
            }
            else
            {
                surface.Evaluate(script, result =>
                {
                    if (disposed || captured != generation)
                        return;
                    pendingEvaluations = Math.Max(0, pendingEvaluations - 1);
                    Trace(HostStage.EvaluateComplete, id);
                    complete(result);
                    Publish();
                });
            }
            // Reaching this point means the native call returned without aborting;
            // a missing marker localizes the fault inside it.
            Trace(HostStage.EvaluateDispatched, id);
            Publish();
        }
        catch
        {
            if (complete != null)
                pendingEvaluations = Math.Max(0, pendingEvaluations - 1);
            Trace(HostStage.EvaluateFailed, id);
            Publish();
            throw;
        }
    }
    private IDisposable? Later(int milliseconds, Action action)
    {
        IDisposable? ticket = null;
        var captured = generation;
        try
        {
            ticket = scheduler.Schedule(TimeSpan.FromMilliseconds(milliseconds), () =>
            {
                if (ticket != null)
                    deferred.Remove(ticket);
                if (disposed || captured != generation)
                    return;
                action();
                Publish();
            });
            deferred.Add(ticket);
            Publish();
            return ticket;
        }
        catch { Trace(HostStage.DeferredFailed); return null; }
    }
    // Page reports arrive through the WebView's registered JS message channel,
    // never through a per-evaluation result callback.
    public void ReportMessage(string message)
    {
        if (disposed)
            return;
        if(message.Contains("\"kind\":\"vidy-capture-diagnostic\""))
        {
            if(active&&mode==HostMode.ProviderActive&&streamCaptureEnabled&&documentUrl==providerUrl&&new Uri(providerUrl!).Host=="www.vidy.st")playbackDiagnostics.ObserveCapture(message,generation);
            return;
        }
        if (message.Contains("\"kind\":\"stream-telemetry\"")) { if (!ProviderMode && active && IsAppDocument(documentUrl)) playbackDiagnostics.Observe(message, generation); return; }
        if (message.Contains("\"kind\":\"stream-subtitle\"")) { ReportStreamSubtitle(message); return; }
        if (message.Contains("\"kind\":\"subtitle-claim\"")) { ClaimSubtitle(message); return; }
        if (message.Contains("\"kind\":\"vidy-hls-capture\"")) { ReportVidyCapture(message); return; }
        if (message.Contains("\"kind\":\"dash-capture\"")) { ReportDashCapture(message); return; }
        if (message.Contains("\"kind\":\"stream-release\"")) { ReleaseStream(message); return; }
        if (message.Contains("\"kind\":\"stream-capture\"")) { ReportStreamCapture(message); return; }
        if (message.Contains("\"kind\":\"stream-player-ready\"")) { if (!ProviderMode && IsAppDocument(documentUrl)) HideCover(); return; }
        if (message.Contains("\"kind\":\"stream-claim\"")) { ClaimStream(); return; }
        if (message.Contains("\"kind\":\"playback\""))
        {
            ReportPlayback(message);
            return;
        }
        if (message.Contains("\"kind\":\"catalog-token\"") || message.Contains("\"kind\":\"progress\"") || message.Contains("\"kind\":\"library\""))
        {
            ReportHandover(message);
            return;
        }
        if (message.Contains("\"kind\":\"provider-context\""))
        {
            ReportProviderContext(message);
            return;
        }
        ReportFocus(message);
    }
    // The app document is the only trusted publisher. The query is ignored so
    // both the plain app URL and the player-return URLs qualify, while provider
    // pages never do.
    public static bool IsAppDocument(string? url)
    {
        if (url == null || !Uri.TryCreate(url, UriKind.Absolute, out var candidate)
            || !Uri.TryCreate(AppUrl, UriKind.Absolute, out var app))
            return false;
        return string.Equals(candidate.Scheme, app.Scheme, StringComparison.OrdinalIgnoreCase)
            && string.Equals(candidate.Host, app.Host, StringComparison.OrdinalIgnoreCase)
            && candidate.Port == app.Port
            && candidate.AbsolutePath == app.AbsolutePath;
    }
    private static readonly Regex ProgressKeyPattern = new("^(movie|tv):[1-9]\\d*(?::[1-9]\\d*:[1-9]\\d*)?$", RegexOptions.Compiled);
    // The app hands over its catalog token and progress over the same rooted
    // channel the provider page can reach. Provider-mode messages are ignored
    // so an external page cannot overwrite either.
    private void ReportHandover(string message)
    {
        // Mode alone is not enough: during the provider-to-app transition the
        // old provider document can still post after the mode already flipped.
        if (ProviderMode || !IsAppDocument(documentUrl))
            return;
        try
        {
            using var document = JsonDocument.Parse(message);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("kind", out var kind) || kind.ValueKind != JsonValueKind.String)
                return;
            string name = kind.GetString() ?? "";
            if (name == "catalog-token")
            {
                string token = root.TryGetProperty("token", out var tokenValue) && tokenValue.ValueKind == JsonValueKind.String ? tokenValue.GetString() ?? "" : "";
                string language = root.TryGetProperty("language", out var languageValue) && languageValue.ValueKind == JsonValueKind.String ? languageValue.GetString() ?? "" : "";
                if (token.Length > 4096 || language.Length > 16)
                    return;
                remote.SetCatalogAuth(new HostCatalogAuth(token, language));
            }
            else if (name == "library")
            {
                if (message.Length > 1_000_000 ||
                    !root.TryGetProperty("saved", out var saved) || saved.ValueKind != JsonValueKind.Array || saved.GetArrayLength() > 500 ||
                    !root.TryGetProperty("continuing", out var continuing) || continuing.ValueKind != JsonValueKind.Array || continuing.GetArrayLength() > 500)
                    return;
                remote.SetLibrary(root);
            }
            else if (name == "progress")
            {
                if (!root.TryGetProperty("entries", out var entries) || entries.ValueKind != JsonValueKind.Array || entries.GetArrayLength() > 500)
                    return;
                var list = new List<HostProgressEntry>();
                foreach (var entry in entries.EnumerateArray())
                {
                    if (entry.ValueKind != JsonValueKind.Object)
                        return;
                    string key = entry.TryGetProperty("key", out var keyValue) && keyValue.ValueKind == JsonValueKind.String ? keyValue.GetString() ?? "" : "";
                    if (!ProgressKeyPattern.IsMatch(key))
                        return;
                    bool watched = entry.TryGetProperty("watched", out var watchedValue) && watchedValue.ValueKind == JsonValueKind.True;
                    if (!entry.TryGetProperty("updatedAt", out var updatedValue) || updatedValue.ValueKind != JsonValueKind.Number || !updatedValue.TryGetInt64(out long updatedAt) || updatedAt < 0)
                        return;
                    list.Add(new HostProgressEntry(key, watched, updatedAt));
                }
                remote.SetProgress(list);
            }
        }
        catch (JsonException) { }
    }
    // The context may arrive after the launch already opened the provider (the
    // session activates it then), so only the document, not the mode, gates it.
    private void ReportProviderContext(string message)
    {
        if (!IsAppDocument(documentUrl))
            return;
        try
        {
            using var document = JsonDocument.Parse(message);
            if (RemoteProtocol.TryProviderContext(document.RootElement, out var context))
            {
                remote.SetProviderContext(context);
                if (providerCoverShown && context.LaunchId == streamLaunchId)
                {
                    coverArtwork = context.Artwork ?? context.NowPlaying.Poster;
                    chrome.SetProviderCoverArtwork(coverArtwork);
                }
            }
        }
        catch (JsonException) { }
    }
    private void ReportStreamCapture(string message)
    {
        if (!active || mode != HostMode.ProviderActive || !streamCaptureEnabled || documentUrl != providerUrl || new Uri(providerUrl!).Host != "vidsrc.buzz" || message.Length > 7_000_000) return;
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("base", out var b) || b.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("playlist", out var p) || p.ValueKind != JsonValueKind.String) return;
            var playlist = p.GetString() ?? "";
            var address = b.GetString() ?? "";
            if (!Uri.TryCreate(address, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.Host != "vidsrc.buzz" || uri.Port != 443 || uri.UserInfo.Length != 0 || uri.AbsolutePath != "/_stream" ||
                playlist.Length > 1_000_000 || !playlist.StartsWith("#EXTM3U") || !playlist.Contains("#EXTINF:") || !playlist.Contains("#EXT-X-ENDLIST") || Regex.IsMatch(playlist, @"#EXT-X-(KEY|MAP|BYTERANGE|MEDIA|STREAM-INF):")) return;
            var variants = new List<JsonElement>();
            if (root.TryGetProperty("variants", out var quality))
            {
                if (quality.ValueKind != JsonValueKind.Array || quality.GetArrayLength() > 8) return;
                int total = 0;
                foreach (var variant in quality.EnumerateArray())
                {
                    if (!ValidStreamVariant(variant, out int length) || (total += length) > 2_000_000) return;
                    variants.Add(variant);
                }
            }
            var payload = JsonSerializer.Serialize(new { launchId = streamLaunchId, playlist, @base = address, variants, subtitles = capturedSubtitles.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray() }, StreamJson);
            playbackDiagnostics.Capture(PlaybackTransport.Hls, generation);
            ReturnToApp(ReturnUrl + "&streamReturn=1");
            pendingStream = payload;
            pendingStreamAt = clock();
        }
        catch (JsonException) { }
    }
    private void ReportVidyCapture(string message)
    {
        if (!active || mode != HostMode.ProviderActive || !streamCaptureEnabled || documentUrl != providerUrl || new Uri(providerUrl!).Host != "www.vidy.st" || message.Length > 1_100_000) return;
        try
        {
            using var parsed = JsonDocument.Parse(message); var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("manifest", out var manifest) || manifest.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("base", out var address) || address.ValueKind != JsonValueKind.String) return;
            VidyHlsPlaylist[]? playlists=null;
            if(root.TryGetProperty("playlists",out var bundle))
            {
                if(bundle.ValueKind!=JsonValueKind.Array||bundle.GetArrayLength()!=2)throw new ArgumentException("Invalid Vidy bundle");
                var children=new List<VidyHlsPlaylist>();
                foreach(var child in bundle.EnumerateArray())
                {
                    if(child.ValueKind!=JsonValueKind.Object||!child.TryGetProperty("base",out var childBase)||childBase.ValueKind!=JsonValueKind.String||!child.TryGetProperty("manifest",out var childManifest)||childManifest.ValueKind!=JsonValueKind.String)throw new ArgumentException("Invalid Vidy child");
                    children.Add(new VidyHlsPlaylist(childBase.GetString()??"",childManifest.GetString()??""));
                }
                playlists=children.ToArray();
            }
            var registration = vidyRelay.Register(manifest.GetString() ?? "", address.GetString() ?? "", streamLaunchId ?? "",playlists);
            var payload = JsonSerializer.Serialize(new { launchId = streamLaunchId, provider = "vidy", transport = playlists==null?"hls-fmp4":"hls", hls = new { url = "http://127.0.0.1:9376" + registration.Path }, subtitles = capturedSubtitles.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray() }, StreamJson);
            playbackDiagnostics.Capture(playlists==null?PlaybackTransport.HlsFmp4:PlaybackTransport.Hls, generation);
            ReturnToApp(ReturnUrl + "&streamReturn=1"); pendingStream = payload; pendingStreamAt = clock();
        }
        catch (JsonException) { }
        catch (ArgumentException)
        {
            playbackDiagnostics.Mark(PlaybackStage.CaptureRejected, generation); streamCaptureEnabled = false; HideCover();
            surface.Evaluate(StreamCapture.CoverScript + "(0)");
        }
    }
    private void ReportDashCapture(string message)
    {
        if (!active || mode != HostMode.ProviderActive || !streamCaptureEnabled || documentUrl != providerUrl || new Uri(providerUrl!).Host != "vidlink.pro" || message.Length > 1_100_000) return;
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("manifest", out var manifest) || manifest.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("base", out var address) || address.ValueKind != JsonValueKind.String) return;
            var registration = streamRelay.Register(manifest.GetString() ?? "", address.GetString() ?? "", streamLaunchId ?? "");
            var payload = JsonSerializer.Serialize(new { launchId = streamLaunchId, transport = "dash", provider = "vidlink", dash = new { url = "http://127.0.0.1:9376" + registration.Path, codecs = registration.Codecs }, subtitles = capturedSubtitles.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray() }, StreamJson);
            playbackDiagnostics.Capture(PlaybackTransport.Dash, generation);
            ReturnToApp(ReturnUrl + "&streamReturn=1");
            pendingStream = payload;
            pendingStreamAt = clock();
        }
        catch (JsonException) { }
        catch (ArgumentException)
        {
            // An unsupported MPD stays in the provider immediately, rather than
            // leaving the loading cover up until the capture deadline expires.
            playbackDiagnostics.Mark(PlaybackStage.CaptureRejected, generation);
            streamCaptureEnabled = false;
            HideCover();
            surface.Evaluate(StreamCapture.CoverScript + "(0)");
        }
    }
    private void ReleaseStream(string message)
    {
        if (ProviderMode || !active || !IsAppDocument(documentUrl)) return;
        try
        {
            using var parsed = JsonDocument.Parse(message);
            if (parsed.RootElement.ValueKind == JsonValueKind.Object && parsed.RootElement.TryGetProperty("launchId", out var launch) && launch.ValueKind == JsonValueKind.String && launch.GetString() == streamLaunchId)
            {
                playbackDiagnostics.Release(generation);
                streamRelay.Clear();
        vidyRelay.Clear();
                capturedSubtitles.Clear();
                capturedSubtitleBytes = 0;
            }
        }
        catch (JsonException) { }
    }
    private static bool ValidStreamVariant(JsonElement value, out int length)
    {
        length = 0;
        if (value.ValueKind != JsonValueKind.Object ||
            !value.TryGetProperty("playlist", out var p) || p.ValueKind != JsonValueKind.String ||
            !value.TryGetProperty("base", out var b) || b.ValueKind != JsonValueKind.String ||
            !value.TryGetProperty("codecs", out var c) || c.ValueKind != JsonValueKind.String) return false;
        string text = p.GetString() ?? "", address = b.GetString() ?? "", codecs = c.GetString() ?? "";
        length = text.Length;
        if (length > 1_000_000 || !text.StartsWith("#EXTM3U") || !text.Contains("#EXTINF:") || !text.Contains("#EXT-X-ENDLIST") || Regex.IsMatch(text, @"#EXT-X-(KEY|MAP|BYTERANGE|MEDIA|STREAM-INF):") ||
            address.Length > 4096 || !Uri.TryCreate(address, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.Host != "vidsrc.buzz" || uri.Port != 443 || uri.UserInfo.Length != 0 || uri.AbsolutePath != "/_stream" ||
            !Regex.IsMatch(codecs, @"\A[a-zA-Z0-9., -]{1,120}\z")) return false;
        foreach (var field in new[] { "width", "height", "bandwidth" })
            if (!value.TryGetProperty(field, out var n) || n.ValueKind != JsonValueKind.Number || !n.TryGetInt32(out int number) || number < 1 || number > (field == "bandwidth" ? 100_000_000 : 8192)) return false;
        if (value.TryGetProperty("videoRange", out var range) && (range.ValueKind != JsonValueKind.String || !(range.GetString() is "SDR" or "PQ" or "HLG"))) return false;
        return true;
    }
    private void ReportStreamSubtitle(string message)
    {
        if (!active || mode != HostMode.ProviderActive || !streamCaptureEnabled || documentUrl != providerUrl || message.Length > 1_100_000) return;
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object ||
                !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("label", out var labelValue) || labelValue.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("text", out var textValue) || textValue.ValueKind != JsonValueKind.String) return;
            var label = ValidSubtitleLabel(labelValue.GetString());
            var text = textValue.GetString();
            if (label == null || text == null || text.Length > 262144 || !text.StartsWith("WEBVTT", StringComparison.Ordinal)) return;
            if (capturedSubtitles.ContainsKey(label) || capturedSubtitles.Count >= 64 || capturedSubtitleBytes + text.Length > 4_194_304) return;
            capturedSubtitles[label] = text;
            capturedSubtitleBytes += text.Length;
        }
        catch (JsonException) { }
    }
    private static string? ValidSubtitleLabel(string? value)
    {
        if (value == null) return null;
        var label = value.Trim();
        int points = 0;
        foreach (var rune in label.EnumerateRunes())
        {
            if (Rune.IsControl(rune)) return null;
            points++;
        }
        if (points < 1 || points > 64) return null;
        if (string.Equals(label, "Off", StringComparison.OrdinalIgnoreCase) || string.Equals(label, "Upload", StringComparison.OrdinalIgnoreCase)) return null;
        return label;
    }
    private void ClaimSubtitle(string message)
    {
        if (ProviderMode || !active || !IsAppDocument(documentUrl)) return;
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object ||
                !root.TryGetProperty("launchId", out var launchValue) || launchValue.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("label", out var labelValue) || labelValue.ValueKind != JsonValueKind.String) return;
            if ((launchValue.GetString() ?? "") != streamLaunchId) return;
            if (!capturedSubtitles.TryGetValue(labelValue.GetString() ?? "", out var text)) return;
            var detail = JsonSerializer.Serialize(new { label = labelValue.GetString(), text }, StreamJson);
            surface.Evaluate("window.dispatchEvent(new CustomEvent('cinesphere-subtitle',{detail:" + detail + "}))");
        }
        catch (JsonException) { }
    }
    private void ClaimStream()
    {
        if (ProviderMode || !active || !IsAppDocument(documentUrl) || pendingStream == null) return;
        var value = pendingStream;
        pendingStream = null;
        if (clock() - pendingStreamAt > 120000) { playbackDiagnostics.Mark(PlaybackStage.HandoffExpired, generation); return; }
        playbackDiagnostics.Claim(generation);
        surface.Evaluate("window.dispatchEvent(new CustomEvent('cinesphere-stream',{detail:" + value + "}))");
    }
    private void ReportPlayback(string message)
    {
        try
        {
            using var document = JsonDocument.Parse(message);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("kind", out var kind) || kind.GetString() != "playback")
                return;
            if (!ProviderMode || !root.TryGetProperty("generation", out var observedGeneration) || !observedGeneration.TryGetInt64(out var sampleGeneration) || sampleGeneration != generation)
                return;
            bool present = root.TryGetProperty("present", out var presentValue) && presentValue.ValueKind == JsonValueKind.True;
            if (!present)
            {
                remote.ReportProviderPlayback(new HostPlayback(false, false, 0, 0, false));
                return;
            }
            bool playing = root.TryGetProperty("playing", out var playingValue) && playingValue.ValueKind == JsonValueKind.True;
            bool muted = root.TryGetProperty("muted", out var mutedValue) && mutedValue.ValueKind == JsonValueKind.True;
            if (!PlaybackNumber(root, "time", out double time) || !PlaybackNumber(root, "duration", out double duration))
                return;
            if (duration <= 0 || time > duration + 2) return;
            if (pendingResume is double target && Math.Abs(time - Math.Min(target, duration)) > 2 && resumeAttempts++ < 10)
            {
                ApplyPlayback(new RemoteCommand { Type = "position", Position = Math.Min(target, duration) });
                return;
            }
            pendingResume = null;
            remote.ReportProviderPlayback(new HostPlayback(true, playing, time, duration, muted));
        }
        catch (JsonException) { }
    }
    private static bool PlaybackNumber(JsonElement root, string name, out double value)
    {
        value = 0;
        return root.TryGetProperty(name, out var element) && element.ValueKind == JsonValueKind.Number && element.TryGetDouble(out value) && double.IsFinite(value) && value >= 0;
    }
    // Only app-mode focus diagnostics arrive here; provider playback is routed above.
    public void ReportFocus(string value)
    {
        if (!disposed)
            remote.ReportNativeInput(value);
    }
    public void Initialize()
    {
        surface.Load(AppUrl);
        chrome.HideBanner();
        surface.FocusApp();
    }
    public void HandleKey(string key, int code, bool down)
    {
        if (disposed || !active)
            return;
        if (!down && !ProviderMode)
        {
            if (key == "Enter") okPress.Accept(false);
            Evaluate("(document.activeElement||document).dispatchEvent(new KeyboardEvent('keyup'," + JsonSerializer.Serialize(new { key, keyCode = code, bubbles = true, cancelable = true }) + "))");
            return;
        }
        if (key == "Enter")
        {
            if (!okPress.Accept(down))
                return;
        }
        else if (!down)
        {
            if (key.StartsWith("Arrow"))
                cursorMotion.Reset();
            return;
        }
        if (ProviderMode)
            NativeCommand(new RemoteCommand { Type = "key", Key = key }, true);
        else
            DispatchKey(key, code);
    }
    private void DispatchKey(string key, int code)
    {
        var sequence = remote.RecordKeyReceived();
        Trace(HostStage.FocusStart, sequence, KeyDetail(key));
        surface.FocusApp();
        // The dispatch is first and unconditional; the focus report is
        // best-effort and must never affect navigation.
        Evaluate("(()=>{const event=new KeyboardEvent('keydown'," + JsonSerializer.Serialize(new
        {
            key,
            keyCode = code,
            bubbles = true,
            cancelable = true
        }) + ");event.cinesphereHold=true;(document.activeElement||document).dispatchEvent(event);try{const e=document.activeElement;const s=getComputedStyle(e);window.cinesphereDirect.postMessage(JSON.stringify({key:" + JsonSerializer.Serialize(key) + ",active:e.dataset.focus,hasFocus:document.hasFocus(),matches:e.matches(':focus'),outline:s.outline,rect:e.getBoundingClientRect().toJSON()}))}catch(_){}})()");
        remote.RecordKeyAcknowledged(sequence);
    }
    private bool ObsoletePage(string url) => IsAppDocument(url) || url == "about:blank" || (retiredUrls.Contains(url) && url != providerUrl);
    public void PageLoaded(string url)
    {
        // Track the loaded document even when the load is not a provider page:
        // handover messages are only trusted from the app document.
        documentUrl = url;
        if (!disposed && active && !ProviderMode && IsAppDocument(url))
            surface.Evaluate("window.dispatchEvent(new Event(\"cinesphere-native-ready\"))");
        if (disposed || !active || !ProviderMode || Suspended || ObsoletePage(url))
            return;
        Trace(HostStage.PageLoaded);
        mode = HostMode.ProviderActive;
        if (streamCaptureEnabled && url == providerUrl)
            ApplyCover();
        InspectProvider();
        videoPending = true;
        MovePointerInPage();
        Publish();
    }
    public void PageError(string url, string message)
    {
        if (disposed || !active || !ProviderMode || Suspended || ObsoletePage(url))
            return;
        HideCover();
        playbackDiagnostics.Mark(PlaybackStage.ProviderError, generation);
        Trace(HostStage.PageError);
        ShowProviderError(message + " · Back returns");
        remote.ReportProviderPage(message);
    }
    private void InspectProvider()
    {
        if (!ProviderMode || Suspended)
            return;
        Evaluate("JSON.stringify({title:document.title,text:(document.body?document.body.innerText:'').slice(0,180),width:innerWidth,height:innerHeight,frames:frames.length,video:(()=>{const v=document.querySelector('video');return v?{paused:v.paused,time:v.currentTime,ready:v.readyState,error:v.error?{code:v.error.code,message:v.error.message}:null}:null})()})");
    }
    private string? coverArtwork;
    private void ShowCover()
    {
        if (providerCoverShown)
            return;
        providerCoverShown = true;
        chrome.ShowProviderCover();
    }
    private void HideCover()
    {
        if (!providerCoverShown)
            return;
        providerCoverShown = false;
        chrome.HideProviderCover();
        coverArtwork = null;
        chrome.SetProviderCoverArtwork(null);
    }
    private void ApplyCover()
    {
        if (!streamCaptureEnabled || streamCoverExpired)
            return;
        var remaining = Math.Max(0, streamCoverUntil - clock());
        if (remaining == 0)
        {
            streamCoverExpired = true;
            playbackDiagnostics.Mark(PlaybackStage.CaptureTimeout, generation);
        }
        surface.Evaluate(StreamCapture.CoverScript + "(" + remaining + (remaining > 0 && coverArtwork != null ? "," + JsonSerializer.Serialize(coverArtwork) : "") + ")");
    }
    public void Drain()
    {
        if (disposed)
            return;
        remote.RecordNativeTick();
        if (!active)
            return;
        if (providerCoverShown && clock() >= streamCoverUntil)
            HideCover();
        if (ProviderMode && chrome.PointerOpacity != (cursorIdle.Visible ? 1 : 0))
            chrome.SetPointerOpacity(cursorIdle.Visible ? 1 : 0);
        if (videoPending)
        {
            videoPending = false;
            if (ProviderMode && !Suspended && !hardwareVideo)
            {
                try
                {
                    surface.EnableHardwareVideo();
                    hardwareVideo = true;
                    remote.ReportNativeInput("Hardware video output enabled");
                    if (providerUrl != null)
                        surface.Load(providerUrl);
                }
                catch (Exception ex)
                {
                    var message = "Video output unavailable: " + ex.GetType().Name + " · Back returns";
                    ShowProviderError(message);
                    remote.ReportNativeInput(message);
                }
            }
        }
        if (mode == HostMode.ProviderActive && clock() - playbackPollAt >= 1000)
        {
            playbackPollAt = clock();
            if (streamCaptureEnabled && documentUrl == providerUrl)
                ApplyCover();
            if (streamCaptureEnabled && hardwareVideo && documentUrl == providerUrl)
                surface.Evaluate((new Uri(providerUrl!).Host == "www.vidy.st" ? VidyCapture.Script : new Uri(providerUrl!).Host == "vidlink.pro" ? VidLinkCapture.Script : StreamCapture.Script) + "(" + generation + ")");
            // The provider page owns its player. Report its top-level video
            // through the rooted message channel; a page without one (for
            // example, a cross-origin failover frame) reports absent. This
            // poll bypasses the traced helper to keep the journal readable.
            surface.Evaluate("(()=>{try{const v=document.querySelector('video');const s=!v||!isFinite(v.duration)||v.duration<=0?{kind:\"playback\",present:false}:{kind:\"playback\",present:true,playing:!v.paused,time:v.currentTime,duration:v.duration,muted:v.muted};s.generation=" + generation + ";window.cinesphereDirect.postMessage(JSON.stringify(s))}catch(_){}})()");
        }
        if (remote.TryDequeueExit())
        {
            chrome.Exit();
            return;
        }
        // The target is consumed even outside provider mode, so a press can
        // never fire after the host has already returned to the app.
        if (remote.TryDequeueNext(out var next) && ProviderMode)
        {
            ReturnToApp(AppUrl + "?playerReturn=1&next=" + Uri.EscapeDataString($"{next.TitleType}:{next.TitleId}:{next.Season}:{next.Episode}"));
            return;
        }
        if (remote.TryDequeueProviderLaunch(out var launch) && !remote.IsLaunchCancelled(launch.LaunchId))
            OpenProvider(launch.Url, launch.LaunchId);
        for (int count = 0; count < 8 && remote.TryDequeueNative(out var command); count++)
            NativeCommand(command);
        Publish();
    }
    public void OpenProvider(string url, string? launchId = null)
    {
        if (disposed || !active)
            return;
        if (!CursorPolicy.Allowed(url))
            return;
        streamRelay.Clear();
        vidyRelay.Clear();
        capturedSubtitles.Clear();
        capturedSubtitleBytes = 0;
        var providerUri = new Uri(url);
        var timestampParameter = providerUri.Host == "www.vidy.st" ? "progress" : "startAt";
        var timestamp = Regex.Match(providerUri.Query, @"(?:^|[?&])" + timestampParameter + @"=([0-9]+)(?:&|$)");
        pendingResume = timestamp.Success && double.TryParse(timestamp.Groups[1].Value, out var position) && position <= 86400 ? position : null;
        resumeAttempts = 0;
        // Only the context published for this exact launch may caption the
        // provider that is actually opening.
        var context = remote.ActivateProviderContext(launchId ?? "");
        coverArtwork = context?.Artwork ?? context?.NowPlaying.Poster;
        chrome.SetProviderCoverArtwork(coverArtwork);
        Advance(HostMode.ProviderLoading, url);
        streamLaunchId = launchId;
        streamCaptureEnabled = !string.IsNullOrEmpty(launchId) && (new Uri(url).Host is "vidsrc.buzz" or "vidlink.pro" or "www.vidy.st") && Regex.IsMatch(new Uri(url).Query, @"(?:^|[?&])nativeStream=1(?:&|$)");
        streamCoverUntil = clock() + 95000;
        if (streamCaptureEnabled)
            ShowCover();
        else
            HideCover();
        playbackDiagnostics.Start(new Uri(url).Host, streamCaptureEnabled, streamLaunchId, generation);
        Trace(HostStage.ProviderOpen);
        surface.Evaluate("document.querySelectorAll('video').forEach(v=>v.pause());window.dispatchEvent(new Event('direct-provider-opening'));");
        cursorMotion.Reset();
        surface.Resize();
        surface.Show();
        chrome.HideBanner();
        chrome.ShowPointer(true);
        WakePointer();
        x = chrome.Width / 2;
        y = chrome.Height / 2;
        PlacePointer();
        remote.UpdateProviderState(new Uri(url).Host switch { "vidsrc.buzz" => "VidSrc player", "vidlink.pro" => "VidLink player", "www.vidy.st" => "Vidy player", _ => "Cinezo player" });
        surface.Load(url);
    }
    public void ReturnToApp(string? url = null)
    {
        if (disposed)
            return;
        var streamReturn = url != null && url.Contains("streamReturn=1");
        if (!streamReturn) HideCover();
        else streamCoverUntil = clock() + 35000;
        Advance(HostMode.App, null);
        Trace(HostStage.ReturnToApp);
        surface.Load("about:blank");
        chrome.ShowPointer(false);
        chrome.HideBanner();
        okPress.Reset();
        cursorMotion.Reset();
        remote.SetAppMode();
        surface.Show();
        surface.FocusApp();
        surface.Resize();
        surface.Load(url ?? ReturnUrl);
    }
    private void WakePointer()
    {
        cursorIdle.Touch();
        chrome.SetPointerOpacity(1);
    }
    public void ShowProviderError(string message)
    {
        if (disposed)
            return;
        Trace(HostStage.BannerShown);
        if (bannerTimer != null)
        {
            deferred.Remove(bannerTimer);
            bannerTimer.Dispose();
        }
        var revision = ++bannerRevision;
        chrome.ShowBanner(message);
        bannerTimer = Later(6000, () =>
        {
            if (revision != bannerRevision)
                return;
            bannerTimer = null;
            if (ProviderMode)
                chrome.HideBanner();
        });
    }
    private void PlacePointer()
    {
        (x, y) = CursorPolicy.Clamp(x, y, chrome.Width, chrome.Height, 0);
        chrome.PlacePointer(x, y);
        MovePointerInPage();
    }
    private void MovePointerInPage()
    {
        if (!ProviderMode || Suspended)
            return;
        var coordinates = JsonSerializer.Serialize(new object[] { x, y, chrome.Width, chrome.Height, "move" });
        surface.Evaluate(clickScript + ".apply(null," + coordinates + ")");
    }
    public void NativeCommand(RemoteCommand command, bool physicalKey = false)
    {
        if (disposed || !active || !ProviderMode)
            return;
        if (command.Type == "cast")
        {
            var marker = $"{command.Action}:{command.TitleType}:{command.TitleId}:{command.Season ?? 0}:{command.Episode ?? 0}";
            if (command.Restart.HasValue) marker += command.Restart.Value ? ":restart" : ":resume";
            ReturnToApp(AppUrl + "?playerReturn=1&cast=" + Uri.EscapeDataString(marker));
            return;
        }
        Trace(HostStage.ProviderInput, 0, KeyDetail(command.Type == "key" ? command.Key : null));
        if (command.Type is "play" or "pause" or "mute" or "seek" or "position")
        {
            ApplyPlayback(command);
            Publish();
            return;
        }
        WakePointer();
        if (!physicalKey || command.Type != "key" || command.Key?.StartsWith("Arrow") != true)
            cursorMotion.Reset();
        if (command.Type == "key")
        {
            switch (command.Key)
            {
                case "Escape":
                    ReturnToApp();
                    return;
                case "ArrowLeft":
                case "ArrowRight":
                case "ArrowUp":
                case "ArrowDown":
                    var delta = cursorMotion.Step(command.Key);
                    x += delta.X;
                    y += delta.Y;
                    break;
                case "Enter":
                    Tap();
                    break;
                case "MediaPlay":
                case "MediaPlayPause":
                    if (providerUrl != null)
                    {
                        var url = providerUrl;
                        Advance(HostMode.ProviderLoading, url);
                        surface.Load(url);
                    }
                    break;
            }
        }
        else if (command.Type == "pointer")
        {
            x += (int)Math.Clamp(command.Dx, -200, 200);
            y += (int)Math.Clamp(command.Dy, -200, 200);
        }
        else if (command.Type == "click")
            Tap();
        PlacePointer();
        Publish();
    }
    // Provider playback is applied to the page's top-level video. Every call is
    // callback-free for the same reason provider taps are.
    private void ApplyPlayback(RemoteCommand command)
    {
        if (command.Type == "play")
            ProviderScript("v.play().catch(()=>{})");
        else if (command.Type == "pause")
            ProviderScript("v.pause()");
        else if (command.Type == "mute")
            ProviderScript("v.muted=!v.muted");
        else if (command.Type == "position" && command.Position is double position)
        {
            var value = JsonSerializer.Serialize(Math.Max(0, Math.Min(position, RemoteProtocol.PositionLimit)));
            ProviderScript("v.currentTime=Math.max(0,Math.min(" + value + ",isFinite(v.duration)&&v.duration>0?v.duration:" + value + "))");
        }
        else if (command.Type == "seek" && double.IsFinite(command.Delta))
        {
            var delta = JsonSerializer.Serialize(Math.Clamp(command.Delta, -60, 60));
            ProviderScript("v.currentTime=Math.max(0,Math.min(v.currentTime+(" + delta + "),isFinite(v.duration)&&v.duration>0?v.duration:v.currentTime))");
        }
    }
    private void ProviderScript(string body) =>
        Evaluate("(()=>{try{const v=document.querySelector('video');if(!v)return;" + body + "}catch(_){}})()");
    private void Tap()
    {
        if (Suspended)
        {
            ShowProviderError("Playback stopped while hidden · Play reloads · Back returns");
            return;
        }
        var arguments = JsonSerializer.Serialize(new object[] { x, y, chrome.Width, chrome.Height });
        // Provider taps run callback-free: Tizen.NUI keeps one result delegate and
        // aborts the process when a superseded callback fires, and repeated phone
        // clicks reach this path fast enough to overlap. Tap feedback is dropped.
        Evaluate(clickScript + ".apply(null," + arguments + ")");
        Later(500, InspectProvider);
    }
    public void Pause()
    {
        if (disposed)
            return;
        active = false;
        Advance(ProviderMode ? HostMode.ProviderSuspended : HostMode.App, providerUrl);
        Trace(HostStage.Pause);
        okPress.Reset();
        cursorMotion.Reset();
        remote.SetActive(false);
        surface.Evaluate("document.querySelectorAll('video').forEach(v=>v.pause());window.dispatchEvent(new Event('direct-suspend'));");
        if (ProviderMode)
        {
            surface.Load("about:blank");
            mode = HostMode.ProviderSuspended;
        }
        Publish();
    }
    public void Resume()
    {
        if (disposed)
            return;
        Trace(HostStage.Resume);
        active = true;
        remote.SetActive(true);
        if (ProviderMode)
            ReturnToApp();
        else
            Advance(HostMode.App, null);
        Publish();
    }
    public void Dispose()
    {
        if (disposed)
            return;
        Trace(HostStage.Terminate);
        disposed = true;
        streamRelay.Clear();
        vidyRelay.Clear();
        generation++;
        pendingEvaluations = 0;
        videoPending = false;
        active = false;
        HideCover();
        capturedSubtitles.Clear();
        capturedSubtitleBytes = 0;
        foreach (var ticket in deferred)
            ticket.Dispose();
        deferred.Clear();
        Publish();
    }
}
