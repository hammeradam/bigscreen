using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace CineSphere.Direct;

// Only controlled lifecycle/stage names, health counters and memory measurements
// belong here. Never record page content, URLs, tokens or text-field values.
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
    private int writing;
    private string? writeError;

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

    public void Record(string stage)
    {
        lock (gate)
        {
            events.Enqueue(new { at = DateTimeOffset.UtcNow, stage = stage.Length > 2048 ? stage.Substring(0, 2048) : stage });
            while (events.Count > Limit) events.Dequeue();
        }
    }

    public object Snapshot()
    {
        lock (gate) return new { previous, current = Current(), writeError };
    }

    // gate is held by callers. The file contains only this run, so previous
    // snapshots never nest and the disk footprint stays bounded across launches.
    private object Current() => new { startedAt, events = events.ToArray(), samples = samples.ToArray() };

    public async Task FlushAsync()
    {
        if (Interlocked.Exchange(ref writing, 1) != 0) return;
        try
        {
            await Task.Run(() =>
            {
                long? residentBytes = null;
                try { using var process = Process.GetCurrentProcess(); residentBytes = process.WorkingSet64; } catch { }
                var sample = new { at = DateTimeOffset.UtcNow, residentBytes, managedBytes = GC.GetTotalMemory(false), health = health() };
                string content;
                lock (gate)
                {
                    samples.Enqueue(sample);
                    while (samples.Count > Limit) samples.Dequeue();
                    content = JsonSerializer.Serialize(Current());
                }
                if (System.Text.Encoding.UTF8.GetByteCount(content) > FileLimit) throw new IOException("Journal size limit");
                File.WriteAllText(path + ".tmp", content);
                File.Move(path + ".tmp", path, true);
                lock (gate) writeError = null;
            }).ConfigureAwait(false);
        }
        catch (Exception ex) { lock (gate) writeError = ex.GetType().Name; }
        finally { Volatile.Write(ref writing, 0); }
    }

    public void Dispose()
    {
        timer.Dispose();
        // Termination/fatal reporting is best-effort and never waits indefinitely.
        try { FlushAsync().Wait(250); } catch { }
    }
}
