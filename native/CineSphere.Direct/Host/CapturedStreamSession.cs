using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace CineSphere.Direct.Host;

// Captured payloads and relay registrations are scoped to one provider launch.
// HostController validates document trust and retains navigation/NUI scheduling.
internal sealed class CapturedStreamSession
{
    private readonly DashRelay streamRelay;
    private readonly VidyHlsRelay vidyRelay;
    private readonly Dictionary<string, string> capturedSubtitles = new(StringComparer.Ordinal);
    private int capturedSubtitleBytes;
    private static readonly JsonSerializerOptions StreamJson = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    public CapturedStreamSession(DashRelay dash, VidyHlsRelay vidy)
    {
        streamRelay = dash;
        vidyRelay = vidy;
    }
    public void Clear()
    {
        streamRelay.Clear();
        vidyRelay.Clear();
        capturedSubtitles.Clear();
        capturedSubtitleBytes = 0;
    }
    public string? Subtitle(string label) => capturedSubtitles.TryGetValue(label, out var text) ? JsonSerializer.Serialize(new { label, text }, StreamJson) : null;
    public (string Payload, PlaybackTransport Transport)? ReportStreamCapture(string message, long generation, string? streamLaunchId)
    {
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("base", out var b) || b.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("playlist", out var p) || p.ValueKind != JsonValueKind.String)
                return null;
            var playlist = p.GetString() ?? "";
            var address = b.GetString() ?? "";
            if (!Uri.TryCreate(address, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.Host != "vidsrc.buzz" || uri.Port != 443 || uri.UserInfo.Length != 0 || uri.AbsolutePath != "/_stream" ||
                playlist.Length > 1_000_000 || !playlist.StartsWith("#EXTM3U") || !playlist.Contains("#EXTINF:") || !playlist.Contains("#EXT-X-ENDLIST") || Regex.IsMatch(playlist, @"#EXT-X-(KEY|MAP|BYTERANGE|MEDIA|STREAM-INF):"))
                return null;
            var variants = new List<JsonElement>();
            if (root.TryGetProperty("variants", out var quality))
            {
                if (quality.ValueKind != JsonValueKind.Array || quality.GetArrayLength() > 8)
                    return null;
                int total = 0;
                foreach (var variant in quality.EnumerateArray())
                {
                    if (!ValidStreamVariant(variant, out int length) || (total += length) > 2_000_000)
                        return null;
                    variants.Add(variant);
                }
            }
            var payload = JsonSerializer.Serialize(new
            {
                launchId = streamLaunchId,
                playlist,
                @base = address,
                variants,
                subtitles = capturedSubtitles.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray()
            }, StreamJson);
            return (payload, PlaybackTransport.Hls);
        }
        catch (JsonException) { }
        return null;
    }
    public (string Payload, PlaybackTransport Transport)? ReportVidyCapture(string message, long generation, string? streamLaunchId)
    {
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("manifest", out var manifest) || manifest.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("base", out var address) || address.ValueKind != JsonValueKind.String)
                return null;
            VidyHlsPlaylist[]? playlists = null;
            if (root.TryGetProperty("playlists", out var bundle))
            {
                if (bundle.ValueKind != JsonValueKind.Array || bundle.GetArrayLength() != 2)
                    throw new ArgumentException("Invalid Vidy bundle");
                var children = new List<VidyHlsPlaylist>();
                foreach (var child in bundle.EnumerateArray())
                {
                    if (child.ValueKind != JsonValueKind.Object || !child.TryGetProperty("base", out var childBase) || childBase.ValueKind != JsonValueKind.String || !child.TryGetProperty("manifest", out var childManifest) || childManifest.ValueKind != JsonValueKind.String)
                        throw new ArgumentException("Invalid Vidy child");
                    children.Add(new VidyHlsPlaylist(childBase.GetString() ?? "", childManifest.GetString() ?? ""));
                }
                playlists = children.ToArray();
            }
            var registration = vidyRelay.Register(manifest.GetString() ?? "", address.GetString() ?? "", streamLaunchId ?? "", playlists);
            var payload = JsonSerializer.Serialize(new
            {
                launchId = streamLaunchId,
                provider = "vidy",
                transport = playlists == null ? "hls-fmp4" : "hls",
                hls = new
                {
                    url = "http://127.0.0.1:9376" + registration.Path
                },
                subtitles = capturedSubtitles.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray()
            }, StreamJson);
            return (payload, playlists == null ? PlaybackTransport.HlsFmp4 : PlaybackTransport.Hls);
        }
        catch (JsonException) { }
        return null;
    }
    public (string Payload, PlaybackTransport Transport)? ReportDashCapture(string message, long generation, string? streamLaunchId)
    {
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("manifest", out var manifest) || manifest.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("base", out var address) || address.ValueKind != JsonValueKind.String)
                return null;
            var registration = streamRelay.Register(manifest.GetString() ?? "", address.GetString() ?? "", streamLaunchId ?? "");
            var payload = JsonSerializer.Serialize(new
            {
                launchId = streamLaunchId,
                transport = "dash",
                provider = "vidlink",
                dash = new
                {
                    url = "http://127.0.0.1:9376" + registration.Path,
                    codecs = registration.Codecs
                },
                subtitles = capturedSubtitles.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray()
            }, StreamJson);
            return (payload, PlaybackTransport.Dash);
        }
        catch (JsonException) { }
        return null;
    }
    private static bool ValidStreamVariant(JsonElement value, out int length)
    {
        length = 0;
        if (value.ValueKind != JsonValueKind.Object ||
            !value.TryGetProperty("playlist", out var p) || p.ValueKind != JsonValueKind.String ||
            !value.TryGetProperty("base", out var b) || b.ValueKind != JsonValueKind.String ||
            !value.TryGetProperty("codecs", out var c) || c.ValueKind != JsonValueKind.String)
            return false;
        string text = p.GetString() ?? "", address = b.GetString() ?? "", codecs = c.GetString() ?? "";
        length = text.Length;
        if (length > 1_000_000 || !text.StartsWith("#EXTM3U") || !text.Contains("#EXTINF:") || !text.Contains("#EXT-X-ENDLIST") || Regex.IsMatch(text, @"#EXT-X-(KEY|MAP|BYTERANGE|MEDIA|STREAM-INF):") ||
            address.Length > 4096 || !Uri.TryCreate(address, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.Host != "vidsrc.buzz" || uri.Port != 443 || uri.UserInfo.Length != 0 || uri.AbsolutePath != "/_stream" ||
            !Regex.IsMatch(codecs, @"\A[a-zA-Z0-9., -]{1,120}\z"))
            return false;
        foreach (var field in new[] { "width", "height", "bandwidth" })
            if (!value.TryGetProperty(field, out var n) || n.ValueKind != JsonValueKind.Number || !n.TryGetInt32(out int number) || number < 1 || number > (field == "bandwidth" ? 100_000_000 : 8192))
                return false;
        if (value.TryGetProperty("videoRange", out var range) && (range.ValueKind != JsonValueKind.String || !(range.GetString() is "SDR" or "PQ" or "HLG")))
            return false;
        return true;
    }
    public void ReportStreamSubtitle(string message, long generation, string? streamLaunchId)
    {
        try
        {
            using var parsed = JsonDocument.Parse(message);
            var root = parsed.RootElement;
            if (root.ValueKind != JsonValueKind.Object ||
                !root.TryGetProperty("generation", out var gen) || gen.ValueKind != JsonValueKind.Number || !gen.TryGetInt64(out long observed) || observed != generation ||
                !root.TryGetProperty("label", out var labelValue) || labelValue.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("text", out var textValue) || textValue.ValueKind != JsonValueKind.String)
                return;
            var label = ValidSubtitleLabel(labelValue.GetString());
            var text = textValue.GetString();
            if (label == null || text == null || text.Length > 262144 || !text.StartsWith("WEBVTT", StringComparison.Ordinal))
                return;
            if (capturedSubtitles.ContainsKey(label) || capturedSubtitles.Count >= 64 || capturedSubtitleBytes + text.Length > 4_194_304)
                return;
            capturedSubtitles[label] = text;
            capturedSubtitleBytes += text.Length;
        }
        catch (JsonException) { }
    }
    private static string? ValidSubtitleLabel(string? value)
    {
        if (value == null)
            return null;
        var label = value.Trim();
        int points = 0;
        foreach (var rune in label.EnumerateRunes())
        {
            if (Rune.IsControl(rune))
                return null;
            points++;
        }
        if (points < 1 || points > 64)
            return null;
        if (string.Equals(label, "Off", StringComparison.OrdinalIgnoreCase) || string.Equals(label, "Upload", StringComparison.OrdinalIgnoreCase))
            return null;
        return label;
    }
}
