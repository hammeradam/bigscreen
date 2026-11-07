using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;

namespace CineSphere.Direct.Host;

public sealed record ProviderPosition(string Key, double Seconds, double Duration, long UpdatedAt, bool Watched);
public sealed class ProviderProgressStore
{
    private readonly object gate = new();
    private readonly string? path;
    private readonly Dictionary<string, ProviderPosition> entries = new();
    private long lastWrite;
    private bool dirty;
    public ProviderProgressStore(string? directory = null)
    {
        path = directory == null ? null : Path.Combine(directory, "provider-progress.json");
        try
        {
            if (path != null && File.Exists(path) && new FileInfo(path).Length <= 1_000_000)
                foreach (var p in JsonSerializer.Deserialize<ProviderPosition[]>(File.ReadAllText(path)) ?? Array.Empty<ProviderPosition>())
                    if (Valid(p.Seconds, p.Duration) && p.Key.Length < 100) entries[p.Key] = p;
        }
        catch { }
    }
    private static bool Valid(double time, double duration) => double.IsFinite(time) && double.IsFinite(duration) && time >= 0 && duration > 0 && time <= duration + 2 && duration <= 86400;
    public ProviderPosition[] Snapshot() { lock (gate) return entries.Values.OrderByDescending(p => p.UpdatedAt).Take(500).ToArray(); }
    public void Record(HostProviderContext context, HostPlayback value)
    {
        if (!value.Present || !Valid(value.Time, value.Duration)) return;
        string key = context.TitleType + ":" + context.TitleId + (context.TitleType == "tv" ? ":" + context.NowPlaying.Season + ":" + context.NowPlaying.Episode : "");
        long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        lock (gate)
        {
            if (entries.TryGetValue(key, out var previous) && previous.Seconds == Math.Min(value.Time, value.Duration) && previous.Duration == value.Duration)
            {
                if (!value.Playing) Flush();
                return;
            }
            dirty = true;
            entries[key] = new ProviderPosition(key, Math.Min(value.Time, value.Duration), value.Duration, now, value.Duration - value.Time <= Math.Min(15, value.Duration * .05));
            if (entries.Count > 500) entries.Remove(entries.Values.OrderBy(p => p.UpdatedAt).First().Key);
            if (now - lastWrite >= 5000 || !value.Playing) Flush();
        }
    }
    public void Flush()
    {
        lock (gate)
        {
            if (path == null || !dirty) return;
            try
            {
                File.WriteAllText(path + ".tmp", JsonSerializer.Serialize(Snapshot()));
                File.Move(path + ".tmp", path, true);
                dirty = false;
                lastWrite = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
}
