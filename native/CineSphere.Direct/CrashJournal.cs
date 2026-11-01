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
    private readonly string path;
    private readonly Func<object> health;
    private readonly System.Threading.Timer timer;
    private readonly JsonElement? previous;
    private readonly DateTimeOffset startedAt = DateTimeOffset.UtcNow;
    private readonly object writeGate = new();
    private Task activeWrite = Task.CompletedTask;
    private long lastFlushAt;
    private bool disposed;
    private string? writeError;
    private object tree = new { totalBytes = 0L, count = 0, processes = Array.Empty<object>() };
    private long treeAt;
    private (long? Usage, long? Limit) cgroup;
    private long cgroupAt;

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
        Record("proc: " + Probe());
        timer = new System.Threading.Timer(_ => { _ = FlushAsync(); }, null, TimeSpan.FromMilliseconds(250), TimeSpan.FromMilliseconds(250));
    }

    public void Record(string stage) => Append(new { at = DateTimeOffset.UtcNow, stage = stage.Length > 2048 ? stage.Substring(0, 2048) : stage });
    public void Record(HostTrace trace) => Append(new { at = trace.At, stage = trace.Stage.ToString(), mode = trace.Mode.ToString(), generation = trace.Generation, operationId = trace.OperationId, detail = trace.Detail });
    private void Append(object entry)
    {
        bool flush;
        lock (gate)
        {
            events.Enqueue(entry);
            while (events.Count > Limit)
                events.Dequeue();
            // Persist stage changes promptly: an abrupt kill can lose whatever has
            // not reached disk, and the final input stage is the evidence we need.
            var now = Environment.TickCount64;
            flush = now - lastFlushAt >= 100;
            if (flush)
                lastFlushAt = now;
        }
        if (flush)
            _ = FlushAsync();
    }

    public object Snapshot()
    {
        // Listing is bounded and outside the journal lock so a slow or denied
        // crash directory never delays the writer.
        var dumps = CrashDumps();
        lock (gate)
            return new
            {
                previous,
                current = Current(),
                writeError,
                crashDumps = dumps
            };
    }

    // gate is held by callers. The file contains only this run, so previous
    // snapshots never nest and the disk footprint stays bounded across launches.
    private object Current() => new { startedAt, events = events.ToArray(), samples = samples.ToArray() };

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
            // process tree and, when readable, the owning cgroup so a platform
            // memory kill is visible instead of looking like a healthy app.
            var now = Environment.TickCount64;
            if (now - treeAt >= 1000)
            {
                tree = CaptureTree();
                treeAt = now;
            }
            if (now - cgroupAt >= 1000)
            {
                cgroup = CaptureCgroup();
                cgroupAt = now;
            }
            var sample = new
            {
                at = DateTimeOffset.UtcNow,
                residentBytes,
                managedBytes = GC.GetTotalMemory(false),
                tree,
                cgroup = new { usageBytes = cgroup.Usage, limitBytes = cgroup.Limit },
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

    // cgroup v2 and v1 layouts, whichever this platform exposes.
    private static (long? Usage, long? Limit) CaptureCgroup()
    {
        try
        {
            foreach (var line in File.ReadLines("/proc/self/cgroup"))
            {
                var parts = line.Split(':', 3);
                if (parts.Length != 3)
                    continue;
                var path = parts[2].Trim();
                if (parts[1].Length == 0)
                {
                    var root = "/sys/fs/cgroup" + path;
                    var usage = ReadNumber(Path.Combine(root, "memory.current"));
                    var limit = ReadNumber(Path.Combine(root, "memory.max"));
                    if (usage != null || limit != null)
                        return (usage, limit);
                }
                else if (parts[1] == "memory")
                {
                    var root = "/sys/fs/cgroup/memory" + path;
                    var usage = ReadNumber(Path.Combine(root, "memory.usage_in_bytes"));
                    var limit = ReadNumber(Path.Combine(root, "memory.limit_in_bytes"));
                    if (usage != null || limit != null)
                        return (usage, limit);
                }
            }
        }
        catch { }
        return (null, null);
    }

    private static long? ReadNumber(string path)
    {
        try
        {
            var text = File.ReadAllText(path).Trim();
            if (text == "max")
                return null;
            return long.TryParse(text, out var value) ? value : null;
        }
        catch { return null; }
    }

    // One-time visibility probe: which cgroup layout the sandbox exposes and how
    // much memory the platform reports overall. Paths and counters only.
    private static string Probe()
    {
        var parts = new List<string>();
        try
        {
            var lines = File.ReadLines("/proc/self/cgroup").Take(3).ToArray();
            parts.Add("cgroup=" + string.Join("|", lines));
        }
        catch (Exception ex) { parts.Add("cgroup=" + ex.GetType().Name); }
        try
        {
            if (!Directory.Exists("/sys/fs/cgroup"))
                parts.Add("cgroupfs=missing");
            else
            {
                var entries = Directory.GetFileSystemEntries("/sys/fs/cgroup").OrderBy(x => x, StringComparer.Ordinal).Take(8).Select(Path.GetFileName);
                parts.Add("cgroupfs=" + string.Join(",", entries));
            }
        }
        catch (Exception ex) { parts.Add("cgroupfs=" + ex.GetType().Name); }
        var (total, available) = ReadSystemMemory();
        parts.Add("memTotal=" + (total?.ToString() ?? "null"));
        parts.Add("memAvailable=" + (available?.ToString() ?? "null"));
        return string.Join(" ", parts);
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

    // Tizen keeps native crash dumps here. SDB refuses to pull from this path,
    // but the application itself may be able to list it; names and sizes only.
    private static object CrashDumps()
    {
        var results = new List<object>();
        foreach (var root in new[] { "/opt/usr/share/crash/dump", "/opt/usr/share/crash", "/var/crash" })
        {
            try
            {
                if (!Directory.Exists(root))
                {
                    results.Add(new { root, exists = false });
                    continue;
                }
                var files = new List<object>();
                foreach (var file in Directory.EnumerateFiles(root))
                {
                    var name = Path.GetFileName(file);
                    if (!name.Contains("cinesphere", StringComparison.OrdinalIgnoreCase))
                        continue;
                    try
                    {
                        var info = new FileInfo(file);
                        files.Add(new { name = info.Name, bytes = info.Length, at = info.LastWriteTimeUtc });
                    }
                    catch { }
                    if (files.Count >= 8)
                        break;
                }
                results.Add(new { root, exists = true, files = files.ToArray() });
            }
            catch (Exception ex) { results.Add(new { root, exists = (bool?)null, error = ex.GetType().Name }); }
        }
        return results.ToArray();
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
