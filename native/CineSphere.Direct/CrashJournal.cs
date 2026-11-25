using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using CineSphere.Direct.Host;

namespace CineSphere.Direct;

// Only controlled lifecycle/stage names, health counters, process identities and
// memory measurements belong here. Never record page content, URLs, tokens or
// text-field values.
public sealed class CrashJournal : IDisposable
{
    private const int Limit = 32, FileLimit = 131072;
    private readonly object gate = new();
    private readonly Queue<object> events = new(), samples = new();
    private readonly Queue<PlaybackDiagnostic> playbackHistory = new();
    private PlaybackDiagnostic? latestPlayback;
    private readonly string path;
    private readonly Func<object> health;
    private readonly System.Threading.Timer timer;
    private readonly JsonElement? previous;
    private readonly DateTimeOffset startedAt = DateTimeOffset.UtcNow;
    private readonly object writeGate = new();
    private Task activeWrite = Task.CompletedTask;
    private bool disposed;
    private string? writeError;
    private object tree = new { totalBytes = 0L, count = 0, processes = Array.Empty<object>() };
    private long treeAt;

    public CrashJournal(string directory, Func<object> health)
    {
        this.health = health;
        path = Path.Combine(directory, "freeze-journal.json");
        try
        {
            Directory.CreateDirectory(directory);
            if (File.Exists(path) && new FileInfo(path).Length <= FileLimit)
            {
                using var document = JsonDocument.Parse(File.ReadAllText(path));
                previous = document.RootElement.Clone();
            }
        }
        catch (Exception ex) { writeError = ex.GetType().Name; }
        Record("startup");
        timer = new System.Threading.Timer(_ => { _ = FlushAsync(); }, null, TimeSpan.FromSeconds(2), TimeSpan.FromSeconds(2));
    }

    public void Record(string stage) => Append(new { at = DateTimeOffset.UtcNow, stage = stage.Length > 2048 ? stage.Substring(0, 2048) : stage });
    public void Record(HostTrace trace) => Append(new { at = trace.At, stage = trace.Stage.ToString(), mode = trace.Mode.ToString(), generation = trace.Generation, operationId = trace.OperationId, detail = trace.Detail });
    public void RecordPlayback(PlaybackDiagnostic value)
    {
        lock(gate)
        {
            var previous=latestPlayback;
            if(previous!=null&&previous.Attempt==value.Attempt&&value.Position==null&&previous.Position!=null)
                value=value with {Position=previous.Position,Duration=previous.Duration,Width=previous.Width,Height=previous.Height,DecodedFrames=previous.DecodedFrames,PresentedFrames=previous.PresentedFrames,Failure=previous.Failure,MetricsAt=previous.MetricsAt??previous.At};
            latestPlayback=value;
            if(previous!=null&&previous.Attempt==value.Attempt&&previous.Provider==value.Provider&&previous.Transport==value.Transport&&previous.Stage==value.Stage&&previous.Width==value.Width&&previous.Height==value.Height&&previous.Failure==value.Failure)return;
            playbackHistory.Enqueue(value);
            while(playbackHistory.Count>Limit)playbackHistory.Dequeue();
        }
    }
    private void Append(object entry)
    {
        lock (gate)
        {
            events.Enqueue(entry);
            while (events.Count > Limit)
                events.Dequeue();
        }
    }

    public object Snapshot()
    {
        lock (gate)
            return new { previous, current = Current(), writeError };
    }

    // Phone diagnostics deliberately exclude samples, process details and raw
    // exception strings from the local crash journal (including the prior run).
    public object PhoneSnapshot()
    {
        lock (gate)
            return new { previous = previous.HasValue ? PhoneRun(previous.Value) : null,
                current = PhoneRun(JsonSerializer.SerializeToElement(Current())),
                writeError = writeError == null ? null : "JournalWriteError" };
    }
    private static JsonElement Property(JsonElement value, string name) =>
        value.ValueKind == JsonValueKind.Object && value.TryGetProperty(name, out var item) ? item : default;
    private static object PhoneRun(JsonElement run)
    {
        var playback = Property(run, "playback");
        return new { events = PhoneEntries(Property(run, "events"), false),
            playback = new { latest = PhoneEntry(Property(playback, "latest"), true),
                history = PhoneEntries(Property(playback, "history"), true) } };
    }
    private static object[] PhoneEntries(JsonElement entries, bool playback) =>
        entries.ValueKind == JsonValueKind.Array
            ? entries.EnumerateArray().TakeLast(Limit).Select(entry => PhoneEntry(entry, playback)).Where(entry => entry != null).Cast<object>().ToArray()
            : Array.Empty<object>();
    private static object? PhoneEntry(JsonElement entry, bool playback)
    {
        var stageValue = Property(entry, "stage");
        if(stageValue.ValueKind != JsonValueKind.String) return null;
        var stage = stageValue.GetString() ?? "";
        if (playback)
        {
            if(!Enum.TryParse<PlaybackStage>(stage, out var parsed) || !Enum.IsDefined(typeof(PlaybackStage), parsed)) return null;
        }
        else if(stage.StartsWith("unhandled:", StringComparison.Ordinal)) stage = "UnhandledException";
        else if(stage.StartsWith("scheduler-error:", StringComparison.Ordinal)) stage = "SchedulerError";
        else if(stage != "startup" && stage != "process-exit" && stage != "terminate" &&
            (!Enum.TryParse<HostStage>(stage, out var host) || !Enum.IsDefined(typeof(HostStage), host))) return null;
        var result = new Dictionary<string, object?> { ["stage"] = stage };
        foreach(var key in new[]{"at", "metricsAt"})
        {
            var value = Property(entry, key);
            if(value.ValueKind == JsonValueKind.String && DateTimeOffset.TryParse(value.GetString(), out var at)) result[key] = at;
        }
        if(!playback) return result;
        foreach(var key in new[]{"attempt", "generation", "position", "duration", "width", "height", "decodedFrames", "presentedFrames"})
        {
            var value = Property(entry, key);
            if(value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number) && double.IsFinite(number) && number >= 0) result[key] = number;
        }
        foreach(var pair in new[]{("provider", new[]{"vidsrc", "vidlink", "cinezo", "vidy"}),
            ("transport", new[]{"web", "hls", "dash", "hls-fmp4"}),
            ("failure", new[]{"UnsupportedCodec", "StartupTimeout", "MediaError", "StreamError", "NetworkError", "CaptureQualityUnavailable", "CaptureSourceUnproven", "CaptureFormatUnsupported", "CaptureFetchFailed"})})
        {
            var value = Property(entry, pair.Item1);
            if(value.ValueKind == JsonValueKind.String && pair.Item2.Contains(value.GetString())) result[pair.Item1] = value.GetString();
        }
        return result;
    }

    // gate is held by callers. The file contains only this run, so previous
    // snapshots never nest and the disk footprint stays bounded across launches.
    private object Current() => new { startedAt, events = events.ToArray(), samples = samples.ToArray(), playback = new { latest = latestPlayback?.Snapshot(), history = playbackHistory.Select(value=>value.Snapshot()).ToArray() } };

    public Task FlushAsync()
    {
        lock (writeGate)
        {
            if (!activeWrite.IsCompleted || disposed)
                return activeWrite;
            activeWrite = Task.Run(WriteSnapshot);
            return activeWrite;
        }
    }

    // The worker sees only immutable/plain health data. It never owns a NUI view.
    private void WriteSnapshot()
    {
        try
        {
            long? residentBytes = null;
            try
            {
                using var process = Process.GetCurrentProcess();
                residentBytes = process.WorkingSet64;
            }
            catch { }
            // The WebView engine runs outside this process. Sample the whole
            // process tree so a platform memory kill is visible instead of
            // looking like a healthy app.
            var now = Environment.TickCount64;
            if (now - treeAt >= 1000)
            {
                tree = CaptureTree();
                treeAt = now;
            }
            var sample = new
            {
                at = DateTimeOffset.UtcNow,
                residentBytes,
                managedBytes = GC.GetTotalMemory(false),
                tree,
                system = SystemMemory(),
                health = health()
            };
            string content;
            lock (gate)
            {
                samples.Enqueue(sample);
                while (samples.Count > Limit)
                    samples.Dequeue();
                content = JsonSerializer.Serialize(Current());
            }
            if (System.Text.Encoding.UTF8.GetByteCount(content) > FileLimit)
                throw new IOException("Journal size limit");
            File.WriteAllText(path + ".tmp", content);
            File.Move(path + ".tmp", path, true);
            lock (gate)
                writeError = null;
        }
        catch (Exception ex) { lock (gate) writeError = ex.GetType().Name; }
    }

    // Reads only process identity and resident memory. Command lines are never
    // included, so page content and tokens cannot leak into the journal.
    private static object CaptureTree()
    {
        var entries = new List<(int Pid, int Parent, long Rss, string Name)>();
        try
        {
            foreach (var directory in Directory.EnumerateDirectories("/proc"))
            {
                var name = Path.GetFileName(directory);
                if (!int.TryParse(name, out var pid))
                    continue;
                try
                {
                    var stat = File.ReadAllText(Path.Combine(directory, "stat"));
                    int open = stat.IndexOf('('), close = stat.LastIndexOf(')');
                    if (open < 0 || close <= open)
                        continue;
                    var fields = stat.Substring(close + 2).Split(' ', StringSplitOptions.RemoveEmptyEntries);
                    if (fields.Length < 2 || !int.TryParse(fields[1], out var parent))
                        continue;
                    long rss = 0;
                    foreach (var line in File.ReadLines(Path.Combine(directory, "status")))
                    {
                        if (!line.StartsWith("VmRSS:", StringComparison.Ordinal))
                            continue;
                        var value = line.Substring(6).Trim().Split(' ')[0];
                        if (long.TryParse(value, out var kilobytes))
                            rss = kilobytes * 1024;
                        break;
                    }
                    entries.Add((pid, parent, rss, stat.Substring(open + 1, close - open - 1)));
                }
                catch { }
            }
        }
        catch { }
        var byParent = new Dictionary<int, List<int>>();
        var byPid = new Dictionary<int, (int Pid, int Parent, long Rss, string Name)>();
        foreach (var entry in entries)
        {
            byPid[entry.Pid] = entry;
            if (!byParent.TryGetValue(entry.Parent, out var children))
                byParent[entry.Parent] = children = new List<int>();
            children.Add(entry.Pid);
        }
        var processes = new List<object>();
        var seen = new HashSet<int> { Environment.ProcessId };
        var queue = new Queue<int>();
        if (byParent.TryGetValue(Environment.ProcessId, out var roots))
            foreach (var pid in roots)
                queue.Enqueue(pid);
        long total = 0;
        while (queue.Count > 0 && processes.Count < 16)
        {
            int pid = queue.Dequeue();
            if (!seen.Add(pid) || !byPid.TryGetValue(pid, out var entry))
                continue;
            total += entry.Rss;
            processes.Add(new { pid, comm = entry.Name.Length > 24 ? entry.Name.Substring(0, 24) : entry.Name, rss = entry.Rss });
            if (byParent.TryGetValue(pid, out var children))
                foreach (var child in children)
                    queue.Enqueue(child);
        }
        return new { totalBytes = total, count = processes.Count, processes = processes.ToArray() };
    }

    private static object SystemMemory()
    {
        var (total, available) = ReadSystemMemory();
        return new { totalBytes = total, availableBytes = available };
    }

    private static (long? Total, long? Available) ReadSystemMemory()
    {
        try
        {
            long? total = null, available = null;
            foreach (var line in File.ReadLines("/proc/meminfo"))
            {
                if (line.StartsWith("MemTotal:", StringComparison.Ordinal))
                    total = Kilobytes(line);
                else if (line.StartsWith("MemAvailable:", StringComparison.Ordinal))
                    available = Kilobytes(line);
                if (total != null && available != null)
                    break;
            }
            return (total, available);
        }
        catch { return (null, null); }
    }

    private static long? Kilobytes(string line)
    {
        int colon = line.IndexOf(':');
        if (colon < 0)
            return null;
        var value = line.Substring(colon + 1).Trim().Split(' ')[0];
        return long.TryParse(value, out var kilobytes) ? kilobytes * 1024 : null;
    }

    public void Dispose()
    {
        Task pending;
        lock (writeGate)
        {
            if (disposed)
                return;
            if (activeWrite.IsCompleted)
                activeWrite = Task.Run(WriteSnapshot);
            pending = activeWrite;
            disposed = true;
        }
        timer.Dispose();
        // Join the actual active write, within the existing termination budget.
        try
        {
            pending.Wait(250);
        }
        catch { }
    }
}
