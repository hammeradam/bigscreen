using CineSphere.Direct;
using CineSphere.Direct.Host;
using CineSphere.Direct.Remote;

internal static class HostCases
{
    public static void Run(Action<bool, string> check)
    {
        var f = new Fixture();
        f.Host.Initialize();
        check(f.Log.SequenceEqual(new[] { "load:" + HostController.AppUrl, "hide-banner", "focus-app" }), "host startup preserves load/banner/focus order");
        f.Host.PageLoaded(HostController.AppUrl);
        f.Host.HandleKey("ArrowRight", 39, false);
        check(f.Surface.Evaluated.Any(script => script.Contains("KeyboardEvent('keyup'") && script.Contains("39")), "app arrow release reaches held-seek controls");
        check(f.Surface.Evaluated.Any(script => script.Contains("cinesphere-native-ready")), "trusted app readiness requests library republishing");
        var context = "{\"kind\":\"provider-context\",\"launchId\":\"launch-1\",\"nowPlaying\":{\"title\":\"The Last of Us\",\"poster\":\"https://image.tmdb.org/t/p/w342/p.jpg\",\"type\":\"tv\",\"season\":2,\"episode\":5,\"episodeTitle\":\"When We Are in Need\",\"hasNext\":true},\"titleType\":\"tv\",\"titleId\":100088,\"next\":{\"season\":2,\"episode\":6}}";
        f.Host.ReportMessage(context);
        check(f.Remote.Contexts.Count == 1 && f.Remote.Contexts[0].LaunchId == "launch-1", "the app can publish a provider context");
        f.Host.ReportMessage("{\"kind\":\"catalog-token\",\"token\":\"tmdb-token\",\"language\":\"en-US\"}");
        check(f.Remote.CatalogAuth is { Token: "tmdb-token", Language: "en-US" }, "the app can publish the catalog token");
        f.Host.ReportMessage("{\"kind\":\"progress\",\"entries\":[{\"key\":\"tv:5:1:2\",\"watched\":true,\"updatedAt\":10}]}");
        check(f.Remote.Progress.Count == 1 && f.Remote.Progress[0] is { Key: "tv:5:1:2", Watched: true, UpdatedAt: 10 }, "the app can publish progress");
        f.Host.ReportMessage("{\"kind\":\"progress\",\"entries\":[{\"key\":\"bad\",\"watched\":true,\"updatedAt\":10}]}");
        check(f.Remote.Progress.Count == 1, "an invalid progress key is dropped");
        check(f.Remote.Inputs.All(value => !value.Contains("tmdb-token")), "the catalog token never reaches native input diagnostics");
        f.Log.Clear();
        f.Host.OpenProvider("https://vidsrc.buzz/embed/tv/100088/2/5", "launch-1");
        check(f.Remote.Activations.SequenceEqual(new[] { "launch-1" }), "the launched provider activates its matching context");
        f.Host.OpenProvider("https://vidsrc.buzz/embed/tv/100088/2/5", "launch-2");
        check(f.Remote.Activations.Last() == "launch-2", "an accepted launch forwards its id to the session");
        f.Host.OpenProvider("https://www.cinezo.st/watch/tv/100088", "launch-3");
        check(f.Remote.Activations.Last() == "launch-2", "a rejected provider URL does not activate a context");
        f.Log.Clear();
        f.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1");
        check(f.Log.SequenceEqual(new[] { "pause-app", "resize", "show", "hide-banner", "pointer:True", "opacity:1", "place:960,540", "move", "provider", "load:https://vidsrc.buzz/embed/movie/1" }), "provider transition preserves one-surface pointer/focus/load order");
        f.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1");
        f.Host.Drain();
        check(f.Log.Count(s => s == "hardware") == 1, "hardware video is enabled only on the deferred pump");
        check(f.Log.Last() == "load:https://vidsrc.buzz/embed/movie/1", "hardware enable is followed by provider reload");
        f.Host.ReportMessage("{\"kind\":\"catalog-token\",\"token\":\"provider-token\",\"language\":\"en-US\"}");
        f.Host.ReportMessage("{\"kind\":\"progress\",\"entries\":[]}");
        check(f.Remote.CatalogAuth is { Token: "tmdb-token" } && f.Remote.Progress.Count == 1, "provider pages cannot publish the catalog token or progress");
        f.Host.ReportMessage(context);
        check(f.Remote.Contexts.Count == 1, "a provider document cannot publish a provider context");
        f.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1");
        f.Host.Drain();
        check(f.Log.Count(s => s == "hardware") == 1, "hardware video is not repeatedly enabled");
        f.Host.HandleKey("Enter", 13, true);
        f.Host.HandleKey("Enter", 13, true);
        check(f.Surface.Evaluated.Count(x => x.StartsWith("helper") && !x.Contains("\"move\"")) == 1, "held OK is latched to one click");
        check(f.Surface.Callbacks.Count == 0, "provider taps and inspections never register evaluation callbacks");
        f.Host.HandleKey("Enter", 13, false);
        f.Host.HandleKey("Enter", 13, true);
        check(f.Surface.Evaluated.Count(x => x.StartsWith("helper") && !x.Contains("\"move\"")) == 2, "OK release allows the next click");
        f.Host.ReportMessage("{\"generation\":" + f.Host.State.Generation + ",\"kind\":\"playback\",\"present\":true,\"playing\":true,\"time\":12,\"duration\":100,\"muted\":false}");
        f.Host.ReportMessage("{\"generation\":" + (f.Host.State.Generation - 1) + ",\"kind\":\"playback\",\"present\":true,\"playing\":true,\"time\":88,\"duration\":100}");
        check(f.Remote.Playbacks.Count == 1 && f.Remote.Playbacks[0].Present && f.Remote.Playbacks[0].Time == 12, "provider playback messages reach the phone state");
        f.Now += 1000;
        f.Host.Drain();
        check(f.Surface.Evaluated.Any(x => x.Contains("kind:\"playback\"")), "the host polls provider playback without a callback");
        f.Remote.Commands.Enqueue(new RemoteCommand { Type = "position", Position = 42 });
        f.Remote.Commands.Enqueue(new RemoteCommand { Type = "play" });
        f.Remote.Commands.Enqueue(new RemoteCommand { Type = "mute" });
        f.Host.Drain();
        check(f.Surface.Evaluated.Any(x => x.Contains("currentTime") && x.Contains("42")), "a provider position seeks the page video");
        check(f.Surface.Evaluated.Any(x => x.Contains(".play()")), "a provider play starts the page video");
        check(f.Surface.Evaluated.Any(x => x.Contains(".muted=!")), "a provider mute toggles the page video");
        check(f.Surface.Callbacks.Count == 0, "provider playback controls register no callbacks");
        f.Remote.Nexts.Enqueue(new ProviderNextTarget("tv", 100088, 2, 6));
        f.Host.Drain();
        check(f.Host.State.Mode == HostMode.App, "provider next returns to the app");
        check(f.Log.Last() == "load:" + HostController.AppUrl + "?playerReturn=1&next=tv%3A100088%3A2%3A6", "provider next loads the one-shot next marker");
        check(f.Log.Contains("app"), "the app mode is restored before the load");
        f.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1");
        f.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1");
        f.Host.NativeCommand(new RemoteCommand { Type = "cast", Action = "play", TitleType = "movie", TitleId = 550 });
        check(f.Host.State.Mode == HostMode.App && f.Log.Last() == "load:" + HostController.AppUrl + "?playerReturn=1&cast=play%3Amovie%3A550%3A0%3A0", "a replacement cast returns from provider with its movie target");
        f.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1");
        f.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1");
        f.Host.Pause();
        check(f.Host.State.Mode == HostMode.ProviderSuspended && !f.Host.State.Active, "pause suspends the current provider");
        f.Host.Resume();
        check(f.Host.State.Mode == HostMode.App && f.Host.State.Active, "resume returns from the provider to the app");
        check(f.Log.Last() == "load:" + HostController.ReturnUrl, "resume preserves the full-page player return path");
        f.Host.Dispose();

        var resumed = new Fixture();
        resumed.Host.Initialize();
        resumed.Host.PageLoaded(HostController.AppUrl);
        resumed.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1?startAt=125");
        resumed.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1?startAt=125");
        string Sample(double time) => System.Text.Json.JsonSerializer.Serialize(new { kind = "playback", generation = resumed.Host.State.Generation, present = true, playing = true, time, duration = 7200, muted = false });
        resumed.Host.ReportMessage(Sample(0));
        check(resumed.Remote.Playbacks.Count == 0 && resumed.Surface.Evaluated.Any(script => script.Contains("currentTime") && script.Contains("125")), "resume seeks the reachable video before saving its initial zero position");
        resumed.Host.ReportMessage(Sample(125));
        check(resumed.Remote.Playbacks.Count == 1 && resumed.Remote.Playbacks[0].Time == 125, "resume is confirmed by an actual video reading");
        resumed.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1?startAt=0");
        resumed.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1?startAt=0");
        resumed.Host.ReportMessage(Sample(40));
        check(resumed.Remote.Playbacks.Count == 1, "start-over does not save the provider's old position while seeking to zero");
        resumed.Host.ReportMessage(Sample(0));
        check(resumed.Remote.Playbacks.Last().Time == 0, "start-over is confirmed by an observed zero position");
        foreach (var provider in new[] { (Host: "www.vidy.st", Path: "/movie/1", Parameter: "progress"), (Host: "vidlink.pro", Path: "/movie/1", Parameter: "startAt") })
        {
            var url = $"https://{provider.Host}{provider.Path}?{provider.Parameter}=125";
            resumed.Host.OpenProvider(url);
            resumed.Host.PageLoaded(url);
            resumed.Remote.Playbacks.Clear();
            resumed.Surface.Evaluated.Clear();
            resumed.Host.ReportMessage(Sample(0));
            check(resumed.Remote.Playbacks.Count == 0 && resumed.Surface.Evaluated.Any(script => script.Contains("currentTime") && script.Contains("125")), $"{provider.Host} resume seeks before accepting startup progress");
            resumed.Host.ReportMessage(Sample(125));
            check(resumed.Remote.Playbacks.Count == 1 && resumed.Remote.Playbacks[0].Time == 125, $"{provider.Host} resume requires an observed target position");
            resumed.Host.OpenProvider($"https://{provider.Host}{provider.Path}?{provider.Parameter}=0");
            resumed.Host.PageLoaded($"https://{provider.Host}{provider.Path}?{provider.Parameter}=0");
            resumed.Remote.Playbacks.Clear();
            resumed.Host.ReportMessage(Sample(40));
            check(resumed.Remote.Playbacks.Count == 0, $"{provider.Host} start-over rejects old position");
            resumed.Host.ReportMessage(Sample(0));
            check(resumed.Remote.Playbacks.Count == 1 && resumed.Remote.Playbacks[0].Time == 0, $"{provider.Host} start-over confirms zero");
        }
        foreach (var query in new[] { "progress=-1", "progress=abc", "progress=86401", "progress=12.5", "startAt=125" })
        {
            var url = "https://www.vidy.st/movie/1?" + query;
            resumed.Host.OpenProvider(url);
            resumed.Host.PageLoaded(url);
            resumed.Remote.Playbacks.Clear();
            resumed.Host.ReportMessage(Sample(0));
            check(resumed.Remote.Playbacks.Count == 1, $"Vidy ignores unsupported timestamp {query}");
        }
        resumed.Host.Dispose();

        var g = new Fixture();
        g.Host.Initialize();
        g.Host.PageLoaded(HostController.AppUrl);
        g.Host.ReportMessage("{\"kind\":\"catalog-token\",\"token\":\"tmdb-token\",\"language\":\"en-US\"}");
        g.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1");
        g.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1");
        g.Host.ReturnToApp();
        g.Host.ReportMessage("{\"kind\":\"catalog-token\",\"token\":\"raced-token\",\"language\":\"en-US\"}");
        check(g.Remote.CatalogAuth is { Token: "tmdb-token" }, "a provider message cannot win the return-to-app race");
        g.Host.PageLoaded(HostController.ReturnUrl);
        g.Host.ReportMessage("{\"kind\":\"catalog-token\",\"token\":\"app-token\",\"language\":\"en-US\"}");
        check(g.Remote.CatalogAuth is { Token: "app-token" }, "the reloaded app page can publish again");
        g.Host.Dispose();

        var h = new Fixture();
        h.Host.Initialize();
        h.Host.PageLoaded(HostController.AppUrl + "?playerReturn=1&next=tv%3A100088%3A2%3A6");
        h.Host.ReportMessage("{\"kind\":\"catalog-token\",\"token\":\"next-token\",\"language\":\"en-US\"}");
        check(h.Remote.CatalogAuth is { Token: "next-token" }, "the next return document is still the app");
        h.Host.Dispose();
    }

    internal sealed class Fixture
    {
        public readonly List<string> Log = new();
        public readonly Surface Surface;
        public readonly Scheduler Scheduler = new();
        public readonly Remote Remote;
        public readonly HostController Host;
        public long Now = 1000;
        public Fixture(Action<PlaybackDiagnostic>? playbackDiagnostics = null)
        {
            Surface = new Surface(Log);
            Remote = new Remote(Log);
            Host = new HostController(Surface, Surface, Remote, Scheduler, "helper", _ => { }, () => Now, playbackDiagnostics: playbackDiagnostics);
        }
    }
    internal sealed class Surface : IWebSurface, IHostChrome
    {
        private readonly List<string> log;
        public readonly List<(string Script, Action<string?> Complete)> Callbacks = new();
        public readonly List<string> Evaluated = new();
        public int Width => 1920;
        public int Height => 1080;
        public float PointerOpacity { get; private set; }
        public Surface(List<string> log) { this.log = log; }
        public void Resize() => log.Add("resize");
        public void Show() => log.Add("show");
        public void FocusApp() => log.Add("focus-app");
        public void Load(string url) => log.Add("load:" + url);
        public void EnableHardwareVideo() => log.Add("hardware");
        public void ShowPointer(bool visible) => log.Add("pointer:" + visible);
        public string? CoverArtwork;
        public void SetProviderCoverArtwork(string? url) => CoverArtwork = url;
        public void ShowProviderCover() => log.Add("cover:on");
        public void HideProviderCover() => log.Add("cover:off");
        public void SetPointerOpacity(float value) { PointerOpacity = value; log.Add("opacity:" + value); }
        public void PlacePointer(int x, int y) => log.Add($"place:{x},{y}");
        public void ShowBanner(string message) => log.Add("banner:" + message);
        public void HideBanner() => log.Add("hide-banner");
        public void Exit() => log.Add("exit");
        public void Evaluate(string script, Action<string?>? complete = null)
        {
            Evaluated.Add(script);
            log.Add(script.Contains("direct-provider-opening") ? "pause-app" : script.Contains("KeyboardEvent") ? "key" : script.StartsWith("helper") ? "move" : "inspect");
            if (complete != null) Callbacks.Add((script, complete));
        }
    }
    internal sealed class Scheduler : IUiScheduler
    {
        public readonly List<Ticket> Tickets = new();
        public IDisposable Schedule(TimeSpan delay, Action action) { var ticket = new Ticket(action); Tickets.Add(ticket); return ticket; }
        public sealed class Ticket : IDisposable
        {
            private readonly Action action;
            public bool Cancelled;
            public Ticket(Action action) { this.action = action; }
            public void Fire(bool force = false) { if (force || !Cancelled) action(); }
            public void Dispose() => Cancelled = true;
        }
    }
    internal sealed class Remote : IHostRemote
    {
        private readonly List<string> log;
        public readonly Queue<ProviderLaunchRequest> Launches = new();
        public readonly Queue<ProviderNextTarget> Nexts = new();
        public readonly Queue<RemoteCommand> Commands = new();
        public readonly List<string> Inputs = new(), Pages = new();
        public readonly List<HostPlayback> Playbacks = new();
        public readonly List<HostProviderContext> Contexts = new();
        public readonly List<string> Activations = new();
        public HostCatalogAuth? CatalogAuth;
        public IReadOnlyList<HostProgressEntry> Progress = Array.Empty<HostProgressEntry>();
        public HostHealth? Health;
        private long sequence;
        public Remote(List<string> log) { this.log = log; }
        public void RecordNativeTick() { }
        public long RecordKeyReceived() => ++sequence;
        public void RecordKeyAcknowledged(long id) { }
        public void ReportNativeInput(string value) => Inputs.Add(value);
        public void ReportProviderPage(string value) => Pages.Add(value);
        public void ReportProviderPlayback(HostPlayback value) => Playbacks.Add(value);
        public void SetProviderContext(HostProviderContext value) => Contexts.Add(value);
        private int activatedContextCount;
        public HostProviderContext? ActivateProviderContext(string launchId)
        {
            Activations.Add(launchId);
            var context = Contexts.Count > activatedContextCount ? Contexts.LastOrDefault() : null;
            activatedContextCount = Contexts.Count;
            return context?.LaunchId == launchId ? context : null;
        }
        public void SetCatalogAuth(HostCatalogAuth? value) => CatalogAuth = value;
        public void SetLibrary(System.Text.Json.JsonElement value) { }
        public void SetProgress(IReadOnlyList<HostProgressEntry> value) => Progress = value;
        public void PublishHostHealth(HostHealth value) => Health = value;
        public void SetActive(bool value) { }
        public void SetAppMode() => log.Add("app");
        public void UpdateProviderState(string value) => log.Add("provider");
        public bool TryDequeueExit() => false;
        public bool TryDequeueNative(out RemoteCommand command) { if (Commands.TryDequeue(out var value)) { command = value; return true; } command = null!; return false; }
        public bool TryDequeueProviderLaunch(out ProviderLaunchRequest launch) { if (Launches.TryDequeue(out var value)) { launch = value; return true; } launch = null!; return false; }
        public bool TryDequeueNext(out ProviderNextTarget target) { if (Nexts.TryDequeue(out var value)) { target = value; return true; } target = null!; return false; }
        public bool IsLaunchCancelled(string launchId) => false;
    }
}
