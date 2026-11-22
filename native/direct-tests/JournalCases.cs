using System.Diagnostics;
using System.Text.Json;
using CineSphere.Direct;
using CineSphere.Direct.Host;

internal static class JournalCases
{
    public static async Task Run(Action<bool, string> check)
    {
        var directory = Path.Combine(Path.GetTempPath(), "journal-ownership-" + Guid.NewGuid());
        Directory.CreateDirectory(directory);
        try
        {
            using var gate = new ManualResetEventSlim();
            var entered = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            using (var journal = new CrashJournal(directory, () => { entered.TrySetResult(true); gate.Wait(); return new { ready = true }; }))
            {
                var writing = journal.FlushAsync();
                await entered.Task.WaitAsync(TimeSpan.FromSeconds(2));
                var joining = journal.FlushAsync();
                bool awaitedExisting = !joining.IsCompleted;
                gate.Set();
                await Task.WhenAll(writing, joining);
                check(awaitedExisting, "concurrent journal flush joins the active write instead of returning early");
            }
            using (var traced = new CrashJournal(Path.Combine(directory, "traced"), () => new { ready = true }))
            {
                traced.Record(new HostTrace(DateTimeOffset.UtcNow, HostStage.ProviderInput, HostMode.ProviderActive, 7, 42));
                traced.Record("unhandled: private-token https://private.example typed text");
                traced.Record("scheduler-error:PrivateException");
                var phone = JsonSerializer.Serialize(traced.PhoneSnapshot());
                check(phone.Contains("UnhandledException") && phone.Contains("SchedulerError"), "phone diagnostics retain categorized native errors");
                check(!phone.Contains("private-token") && !phone.Contains("private.example") && !phone.Contains("PrivateException"), "phone journal excludes raw exceptions and private content");
                await traced.FlushAsync();
                traced.Record(new HostTrace(DateTimeOffset.UtcNow, HostStage.ProviderInput, HostMode.ProviderActive, 7, 42));
                var events = JsonSerializer.SerializeToElement(traced.Snapshot()).GetProperty("current").GetProperty("events");
                var last = events[events.GetArrayLength() - 1];
                check(last.GetProperty("stage").GetString() == "ProviderInput", "structured traces persist the host stage");
                check(last.GetProperty("mode").GetString() == "ProviderActive", "structured traces persist the host mode");
                check(last.GetProperty("generation").GetInt64() == 7 && last.GetProperty("operationId").GetInt64() == 42, "structured traces persist generation and operation identity");
            }
            using var blocked = new ManualResetEventSlim();
            var started = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            var slow = new CrashJournal(Path.Combine(directory, "slow"), () => { started.TrySetResult(true); blocked.Wait(); return new { ready = true }; });
            var pending = slow.FlushAsync();
            try
            {
                await started.Task.WaitAsync(TimeSpan.FromSeconds(2));
                var elapsed = Stopwatch.StartNew();
                slow.Dispose();
                check(elapsed.ElapsedMilliseconds < 1000, "journal shutdown preserves a finite termination budget");
                check(!pending.IsCompleted, "shutdown does not cancel or replace an in-progress atomic write");
            }
            finally { blocked.Set(); }
            await pending;
            slow.Dispose();
            check(File.Exists(Path.Combine(directory, "slow", "freeze-journal.json")), "a bounded shutdown still permits its active write to finish");
            var unavailable = Path.Combine(directory, "not-a-directory");
            File.WriteAllText(unavailable, "occupied");
            using var failed = new CrashJournal(unavailable, () => new { ready = true });
            await failed.FlushAsync();
            var snapshot = JsonSerializer.SerializeToElement(failed.Snapshot());
            check(snapshot.GetProperty("writeError").ValueKind == JsonValueKind.String, "unavailable diagnostics storage is reported without throwing");
        }
        finally { Directory.Delete(directory, true); }
    }
}
