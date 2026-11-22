using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using CineSphere.Direct.Host;

namespace CineSphere.Direct.Remote;

public sealed class RemoteCommand
{
    public long Id { get; set; }
    public string Type { get; set; } = "";
    public string? Key { get; set; }
    public string? FieldId { get; set; }
    public string? Text { get; set; }
    public double Delta { get; set; }
    public double? Position { get; set; }
    public int? Count { get; set; }
    public string? Direction { get; set; }
    public double Dx { get; set; }
    public double Dy { get; set; }
    public bool? Restart { get; set; }
    public string? Action { get; set; }
    public string? TitleType { get; set; }
    public long? TitleId { get; set; }
    public int? Season { get; set; }
    public int? Episode { get; set; }
    public long HostRevision { get; set; }
    public long AcceptedAt { get; set; }
}

public sealed class ProviderLaunchRequest
{
    public string LaunchId { get; set; } = "";
    public string Url { get; set; } = "";
    public long HostRevision { get; set; }
    public long AcceptedAt { get; set; }
}

// The next episode the active provider context points at, resolved by the
// session so the host can relaunch the app with the marker it understands.
public sealed record ProviderNextTarget(string TitleType, long TitleId, int Season, int Episode);

public sealed class RemoteRequestError : Exception
{
    public readonly int Status;
    public readonly object? Payload;
    public RemoteRequestError(int status, object? payload = null) { Status = status; Payload = payload; }
}

public static class RemoteProtocol
{
    public const int Version = 8;
    public const int QueueLimit = 128;
    public const int LaunchLimit = 4;
    public const int TextLimit = 8192;
    public const int BackspaceLimit = 100;
    public const int PositionLimit = 86400;
    public const long CommandLifetimeMs = 2000;
    public static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static RemoteRequestError Reconnect() => new(409, new
    {
        error = "reconnect",
        reconnect = true,
        protocolVersion = Version
    });
    public static RemoteRequestError StaleRevision(long hostRevision) => new(409, new
    {
        error = "host-revision",
        reconnect = false,
        hostRevision
    });
    public static bool IsFresh(long revision, long acceptedAt, long currentRevision, DateTimeOffset now) =>
        revision == currentRevision && now.ToUnixTimeMilliseconds() - acceptedAt <= CommandLifetimeMs;
    public static void ValidateCommand(RemoteCommand command, string mode, HashSet<string> fieldIds)
    {
        bool key = command.Type == "key" && command.Key is "ArrowLeft" or "ArrowRight" or "ArrowUp" or "ArrowDown" or "Enter" or "Escape";
        bool next = command.Type == "next";
        bool position = command.Type == "position" && command.Position is double seconds && double.IsFinite(seconds) && seconds >= 0 && seconds <= PositionLimit;
        bool transport = command.Type is "play" or "pause" or "mute" || position || (command.Type == "seek" && double.IsFinite(command.Delta) && Math.Abs(command.Delta) <= 60);
        bool cast = command.Type == "cast"
            && command.Action is "play" or "open"
            && command.TitleType is "movie" or "tv"
            && command.TitleId is long titleId && titleId is >= 1 and <= 1_000_000_000
            && (command.Season is null || command.Season is >= 1 and <= 1000)
            && (command.Episode is null || command.Episode is >= 1 and <= 1000)
            && (command.TitleType == "movie" || command.Action == "open" || (command.Season != null && command.Episode != null))
            && (command.TitleType == "tv" || (command.Season == null && command.Episode == null));
        bool show = command.Type == "show" && command.TitleType == "tv" && command.TitleId is >= 1 and <= 1_000_000_000 &&
            ((command.Action is "follow" or "unfollow" && command.Season == null && command.Episode == null) ||
            (command.Action is "watched" or "unwatched" && command.Season is >= 1 and <= 1000 && command.Episode is >= 1 and <= 1000));
        bool text = command.Type == "text" && command.FieldId != null && fieldIds.Contains(command.FieldId) && command.Text != null && command.Text.Length <= TextLimit;
        bool insert = command.Type == "insert" && command.FieldId != null && fieldIds.Contains(command.FieldId) && command.Text != null && command.Text.Length is > 0 and <= TextLimit;
        bool backspace = command.Type == "backspace" && command.FieldId != null && fieldIds.Contains(command.FieldId) && command.Count is int count && count is >= 1 and <= BackspaceLimit;
        bool field = command.Type == "field" && ((command.Direction is "next" or "previous") || (command.FieldId != null && fieldIds.Contains(command.FieldId)));
        bool submit = command.Type == "submit";
        bool volume = command.Type == "volume" && command.Action is "up" or "down" or "mute";
        bool power = command.Type == "power" && command.Action is "off";
        bool valid = mode == "provider"
            ? key || next || transport || cast || volume || power || command.Type == "click" || (command.Type == "pointer" && double.IsFinite(command.Dx) && double.IsFinite(command.Dy) && Math.Abs(command.Dx) <= 200 && Math.Abs(command.Dy) <= 200)
            : key || next || transport || cast || show || text || insert || backspace || field || submit || volume || power;
        if (!valid) throw new RemoteRequestError(400);
        // Drop irrelevant client properties, so secrets cannot hitchhike on navigation commands.
        if (command.Type is not ("text" or "insert")) command.Text = null;
        if (command.Type is not ("text" or "insert" or "backspace" or "field")) command.FieldId = null;
        if (command.Type != "backspace") command.Count = null;
        if (command.Type != "field") command.Direction = null;
        if (command.Type != "key") command.Key = null;
        if (command.Type != "position") command.Position = null;
        if (command.Type is not ("cast" or "show" or "volume" or "power")) { command.Action = null; command.TitleType = null; command.TitleId = null; command.Season = null; command.Episode = null; }
    }
    public static bool HasRevision(JsonElement body) => body.ValueKind == JsonValueKind.Object && body.TryGetProperty("hostRevision", out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt64(out _);
    public static long Revision(JsonElement body) => body.GetProperty("hostRevision").GetInt64();
    public static bool ValidLaunchId(string value) => value.Length is > 0 and <= 100 && value.All(c => char.IsLetterOrDigit(c) || c is '-' or '_');
    public static string Str(JsonElement body, string name) => body.ValueKind == JsonValueKind.Object && body.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
    public static bool Bool(JsonElement body, string name) => body.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;
    public static double Number(JsonElement body, string name)
    {
        if (!body.TryGetProperty(name, out var value)) return 0;
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out double result) || !double.IsFinite(result) || result < 0) throw new RemoteRequestError(400);
        return result;
    }
    public static string Limit(string text, int length) => text.Length > length ? text.Substring(0, length) : text;
    public static bool ValidPoster(string value) =>
        value.Length <= 2048 && Uri.TryCreate(value, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && uri.Host == "image.tmdb.org"
        && uri.AbsolutePath.StartsWith("/t/p/", StringComparison.Ordinal);
    public static bool TryNowPlaying(JsonElement element, out HostNowPlaying value)
    {
        value = null!;
        if (element.ValueKind != JsonValueKind.Object) return false;
        if (!element.TryGetProperty("title", out var title) || title.ValueKind != JsonValueKind.String) return false;
        string text = title.GetString()!;
        if (text.Length is < 1 or > 160) return false;
        string? poster = null;
        if (element.TryGetProperty("poster", out var posterValue) && posterValue.ValueKind != JsonValueKind.Null)
        {
            if (posterValue.ValueKind != JsonValueKind.String) return false;
            poster = posterValue.GetString();
            if (poster == null || !ValidPoster(poster)) return false;
        }
        if (!element.TryGetProperty("type", out var typeValue) || typeValue.ValueKind != JsonValueKind.String) return false;
        string type = typeValue.GetString()!;
        if (type is not ("movie" or "tv")) return false;
        if (!TryEpisodeField(element, "season", out int? season) || !TryEpisodeField(element, "episode", out int? episode)) return false;
        if (type == "tv")
        {
            if (season == null || episode == null) return false;
        }
        else if (season != null || episode != null) return false;
        string? episodeTitle = null;
        if (element.TryGetProperty("episodeTitle", out var episodeTitleValue) && episodeTitleValue.ValueKind != JsonValueKind.Null)
        {
            if (type != "tv" || episodeTitleValue.ValueKind != JsonValueKind.String) return false;
            episodeTitle = episodeTitleValue.GetString();
            if (episodeTitle == null || episodeTitle.Length > 160) return false;
        }
        if (!element.TryGetProperty("hasNext", out var hasNext) || hasNext.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return false;
        value = new HostNowPlaying(text, poster, type, season, episode, episodeTitle, hasNext.GetBoolean());
        return true;
    }
    public static bool TryProviderContext(JsonElement element, out HostProviderContext value)
    {
        value = null!;
        if (element.ValueKind != JsonValueKind.Object) return false;
        if (!element.TryGetProperty("launchId", out var launchIdValue) || launchIdValue.ValueKind != JsonValueKind.String) return false;
        string launchId = launchIdValue.GetString() ?? "";
        if (!ValidLaunchId(launchId)) return false;
        if (!element.TryGetProperty("nowPlaying", out var nowPlayingValue) || !TryNowPlaying(nowPlayingValue, out var nowPlaying)) return false;
        if (!element.TryGetProperty("titleType", out var typeValue) || typeValue.ValueKind != JsonValueKind.String) return false;
        string titleType = typeValue.GetString()!;
        if (titleType is not ("movie" or "tv") || titleType != nowPlaying.Type) return false;
        if (!element.TryGetProperty("titleId", out var idValue) || idValue.ValueKind != JsonValueKind.Number
            || !idValue.TryGetInt64(out long titleId) || titleId is < 1 or > 1_000_000_000) return false;
        int? nextSeason = null, nextEpisode = null;
        if (element.TryGetProperty("next", out var nextValue) && nextValue.ValueKind != JsonValueKind.Null)
        {
            // Next is a tv episode immediately after the one playing.
            if (titleType != "tv" || nextValue.ValueKind != JsonValueKind.Object) return false;
            if (!TryEpisodeField(nextValue, "season", out nextSeason) || nextSeason == null) return false;
            if (!TryEpisodeField(nextValue, "episode", out nextEpisode) || nextEpisode == null) return false;
            if (nowPlaying.Season is not int season || nowPlaying.Episode is not int episode) return false;
            if (nextSeason < season || (nextSeason == season && nextEpisode <= episode)) return false;
        }
        // The card's Next button and the stored target must agree.
        if (nowPlaying.HasNext != (nextSeason != null)) return false;
        string? artwork = null;
        if (element.TryGetProperty("artwork", out var art) && art.ValueKind == JsonValueKind.String)
        {
            var url = art.GetString();
            if (url != null && ValidPoster(url) && Uri.TryCreate(url, UriKind.Absolute, out var uri)
                && uri.UserInfo.Length == 0 && uri.IsDefaultPort) artwork = url;
        }
        // Artwork is optional decoration; invalid/missing art must not block playback.
        value = new HostProviderContext(launchId, nowPlaying, titleType, titleId, nextSeason, nextEpisode, artwork);
        return true;
    }
    private static bool TryEpisodeField(JsonElement element, string name, out int? value)
    {
        value = null;
        if (!element.TryGetProperty(name, out var property) || property.ValueKind == JsonValueKind.Null) return true;
        if (property.ValueKind != JsonValueKind.Number || !property.TryGetInt32(out int number) || number is < 1 or > 1000) return false;
        value = number;
        return true;
    }
}
