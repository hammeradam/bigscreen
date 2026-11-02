using CineSphere.Direct;
using CineSphere.Direct.Host;
using CineSphere.Direct.Remote;

internal static class HostOwnershipCases
{
    public static void Run(Action<bool, string> check)
    {
        var failures = new List<string>();
        void Verify(bool value, string label) { if (value) check(true, label); else failures.Add(label); }
        const string a = "https://vidsrc.buzz/embed/movie/1", b = "https://vidsrc.buzz/embed/movie/2";
        var f = new HostCases.Fixture();
        f.Host.OpenProvider(a);
        f.Host.PageLoaded(a);
        f.Host.HandleKey("Enter", 13, true);
        var timer = f.Scheduler.Tickets.Last();
        f.Host.OpenProvider(b);
        int log = f.Log.Count, evaluations = f.Surface.Evaluated.Count;
        timer.Fire(true);
        Verify(f.Remote.Pages.Count == 0 && f.Surface.Callbacks.Count == 0, "provider A completions cannot report into B");
        Verify(f.Log.Count == log && f.Surface.Evaluated.Count == evaluations, "provider A timers cannot refocus or inspect B");
        Verify(f.Host.State.PendingEvaluations == 0 && timer.Cancelled, "new navigation releases old logical operations and cancellation handles");
        f.Host.Dispose();

        f = new HostCases.Fixture();
        f.Host.OpenProvider(a);
        f.Host.ShowProviderError("first");
        var oldBanner = f.Scheduler.Tickets.Last();
        f.Host.ShowProviderError("second");
        int hidden = f.Log.Count(x => x == "hide-banner");
        oldBanner.Fire(true);
        Verify(f.Log.Count(x => x == "hide-banner") == hidden, "old banner timeout cannot hide a newer error");
        f.Scheduler.Tickets.Last().Fire();
        Verify(f.Log.Count(x => x == "hide-banner") == hidden + 1, "current banner timeout still hides its own error");
        f.Host.Dispose();

        f = new HostCases.Fixture();
        f.Remote.Launches.Enqueue(new ProviderLaunchRequest { LaunchId = "launch-a", Url = a });
        f.Remote.Launches.Enqueue(new ProviderLaunchRequest { LaunchId = "launch-b", Url = b });
        f.Remote.Launches.Enqueue(new ProviderLaunchRequest { LaunchId = "launch-a-2", Url = a });
        for (int i = 0; i < 20; i++) f.Remote.Commands.Enqueue(new RemoteCommand { Type = "pointer", Dx = 1 });
        f.Host.Drain();
        Verify(f.Remote.Launches.Count == 2, "one pump tick admits at most one provider launch");
        Verify(f.Remote.Commands.Count == 12, "one pump tick admits at most eight native commands");
        f.Host.Dispose();

        f = new HostCases.Fixture();
        f.Host.OpenProvider(a); f.Host.PageLoaded(a);
        check(f.Surface.Callbacks.Count == 0, "provider inspection registers no completion callback");
        var generation = f.Host.State.Generation;
        f.Host.Pause();
        log = f.Log.Count;
        f.Host.HandleKey("ArrowRight", 39, true);
        Verify(f.Log.Count == log && f.Remote.Pages.Count == 0, "pause suppresses hidden input");
        Verify(f.Host.State.Generation > generation, "pause advances host navigation generation");
        f.Host.Resume(); f.Host.OpenProvider(a); f.Host.PageLoaded(a);
        f.Host.Dispose();
        log = f.Log.Count;
        f.Host.HandleKey("ArrowRight", 39, true);
        f.Host.PageLoaded(a);
        Verify(f.Log.Count == log, "termination cannot leave callbacks touching the surface");

        f = new HostCases.Fixture();
        f.Host.OpenProvider(a); f.Host.OpenProvider(b);
        log = f.Log.Count;
        f.Host.PageLoaded(a); f.Host.PageError(a, "old error");
        Verify(f.Host.State.Mode == HostMode.ProviderLoading && f.Log.Count == log, "known obsolete page events cannot activate or show errors over B");
        f.Host.Dispose();
        check(failures.Count == 0, string.Join("; ", failures));
    }
}
