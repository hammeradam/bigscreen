using CineSphere.Direct.Host;
internal static class ProviderProgressCases
{
    public static void Run(Action<bool, string> check)
    {
        string directory = Path.Combine(Path.GetTempPath(), "provider-progress-" + Guid.NewGuid());
        Directory.CreateDirectory(directory);
        try
        {
            var context = new HostProviderContext("launch-1", new HostNowPlaying("Alien", null, "movie", null, null, null, false), "movie", 550, null, null);
            var store = new ProviderProgressStore(directory);
            store.Record(context, new HostPlayback(true, false, 125, 7200, false));
            var restored = new ProviderProgressStore(directory).Snapshot();
            check(restored.Length == 1 && restored[0].Key == "movie:550" && restored[0].Seconds == 125, "observed seek-bar time persists across native restarts");
            store.Record(context, new HostPlayback(false, false, 0, 0, false));
            store.Record(context, new HostPlayback(true, true, double.NaN, 7200, false));
            store.Record(context, new HostPlayback(true, true, 9000, 7200, false));
            check(store.Snapshot()[0].Seconds == 125, "absent or invalid video readings never replace valid progress");
            store.Record(context, new HostPlayback(true, false, 0, 7200, false));
            check(store.Snapshot()[0].Seconds == 0, "observed start-over position replaces the old timestamp");
            store.Record(context, new HostPlayback(true, false, 7195, 7200, false));
            check(store.Snapshot()[0].Watched, "observed completion marks provider progress watched");
            var episode = context with { TitleType = "tv", TitleId = 5, NowPlaying = context.NowPlaying with { Type = "tv", Season = 2, Episode = 6 } };
            store.Record(episode, new HostPlayback(true, false, 75, 1800, false));
            check(store.Snapshot().Any(p => p.Key == "tv:5:2:6" && p.Seconds == 75), "provider readings are isolated by title and episode");
        }
        finally { Directory.Delete(directory, true); }
    }
    public static async Task Integration(Action<bool, string> check)
    {
        using var f = new DirectFixture();
        string token = await f.Pair(check);
        using var library = System.Text.Json.JsonDocument.Parse("{\"saved\":[],\"continuing\":[{\"key\":\"movie:550\",\"type\":\"movie\",\"id\":550,\"title\":\"Alien\",\"provider\":\"vidsrc\",\"seconds\":0,\"updatedAt\":1}]}");
        f.Server.SetLibrary(library.RootElement);
        var context = new HostProviderContext("launch-1", new HostNowPlaying("Alien", null, "movie", null, null, null, false), "movie", 550, null, null);
        f.Server.SetProviderContext(context); f.Server.ActivateProviderContext("launch-1"); f.Server.UpdateProviderState("VidSrc");
        f.Server.ReportProviderPlayback(new HostPlayback(true, true, 125, 7200, false));
        var phone = await f.Json(await f.Send("/api/state", token: token), check);
        var collection = await f.Json(await f.Send("/api/catalog/library", token: token), check);
        check(phone.GetProperty("playback").GetProperty("time").GetDouble() == collection.GetProperty("continuing")[0].GetProperty("seconds").GetDouble(), "phone seek bar and Continue Watching share one observed timestamp");
        check(collection.GetProperty("continuing")[0].GetProperty("positionKnown").GetBoolean(), "phone library identifies verified provider positions");
        var records = await f.Json(await f.Send("/tv/provider-progress", tv: true), check);
        check(records[0].GetProperty("seconds").GetDouble() == 125, "trusted app endpoint exposes the observed timestamp for IndexedDB import");
        f.Server.SetAppMode(); f.Server.ReportProviderPlayback(new HostPlayback(true, false, 999, 7200, false));
        records = await f.Json(await f.Send("/tv/provider-progress", tv: true), check);
        check(records[0].GetProperty("seconds").GetDouble() == 125, "late provider readings after returning to the app cannot overwrite progress");

        long now = 1000;
        var surface = new HostCases.Surface(new List<string>());
        var host = new HostController(surface, surface, f.Server, new HostCases.Scheduler(), "helper", _ => { }, () => now);
        host.Initialize();
        host.PageLoaded(HostController.AppUrl);
        f.Server.SetProviderContext(context with { LaunchId = "launch-2" });
        const string url = "https://www.vidy.st/movie/550?nativeStream=1";
        host.OpenProvider(url, "launch-2");
        host.PageLoaded(url);
        void ReportPosition(double time) => host.ReportMessage(System.Text.Json.JsonSerializer.Serialize(
            new { kind = "playback", generation = host.State.Generation, present = true, playing = true, time, duration = 7200 }));

        ReportPosition(0.155);
        records = await f.Json(await f.Send("/tv/provider-progress", tv: true), check);
        check(records[0].GetProperty("seconds").GetDouble() == 125, "covered capture startup cannot overwrite saved provider progress");
        phone = await f.Json(await f.Send("/api/state", token: token), check);
        check(phone.GetProperty("playback").GetProperty("time").GetDouble() == 0.155, "covered capture still reports live phone playback");

        now += 95000;
        host.Drain();
        ReportPosition(12);
        records = await f.Json(await f.Send("/tv/provider-progress", tv: true), check);
        check(records[0].GetProperty("seconds").GetDouble() == 125, "late provider readings after a capture timeout cannot overwrite progress");
        host.Dispose();
    }
}
