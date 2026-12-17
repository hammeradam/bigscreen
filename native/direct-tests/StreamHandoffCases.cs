using System.Text.Json;
using CineSphere.Direct.Host;
internal static class StreamHandoffCases
{
    public static void Run(Action<bool,string> check)
    {
        var f = new HostCases.Fixture();
        const string url = "https://vidsrc.buzz/embed/movie/1?nativeStream=1";
        f.Host.Initialize(); f.Host.PageLoaded(HostController.AppUrl);
        f.Host.OpenProvider(url, "capture-1"); f.Host.PageLoaded(url);
        string Sample(long generation) => JsonSerializer.Serialize(new { kind = "stream-capture", generation, playlist = "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST", @base = "https://vidsrc.buzz/_stream?id=1" });
        f.Host.ReportMessage(Sample(f.Host.State.Generation - 1));
        check(f.Host.State.Mode != HostMode.App, "stale stream capture cannot navigate the host");
        f.Host.ReportMessage(Sample(f.Host.State.Generation).Replace("vidsrc.buzz/_stream", "attacker.example/_stream"));
        check(f.Host.State.Mode != HostMode.App, "capture from an unapproved origin cannot return the host");
        f.Host.ReportMessage(Sample(f.Host.State.Generation));
        check(f.Host.State.Mode == HostMode.App && f.Log.Last().Contains("streamReturn=1"), "current stream capture returns to native app");
        f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        check(!f.Surface.Evaluated.Any(s => s.Contains("new CustomEvent('cinesphere-stream'")), "provider document cannot claim captured stream during return race");
        f.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        var deliveries = f.Surface.Evaluated.Count(s => s.Contains("new CustomEvent('cinesphere-stream'"));
        check(deliveries == 1 && f.Surface.Evaluated.Last().Contains("capture-1"), "trusted app receives launch-bound stream once");
        f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        check(f.Surface.Evaluated.Count(s => s.Contains("new CustomEvent('cinesphere-stream'")) == deliveries, "stream handoff cannot be replayed");
        var expired = new HostCases.Fixture();
        expired.Host.OpenProvider(url, "expired"); expired.Host.PageLoaded(url);
        expired.Host.ReportMessage(Sample(expired.Host.State.Generation));
        expired.Now += 120001;
        expired.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        expired.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        check(!expired.Surface.Evaluated.Any(s => s.Contains("new CustomEvent('cinesphere-stream'")), "expired playlist is never delivered");
        var g = new HostCases.Fixture(); g.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1"); g.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1");
        g.Host.ReportMessage(Sample(g.Host.State.Generation));
        check(g.Host.State.Mode != HostMode.App, "non-opted provider stays in provider mode");

        CheckPlaybackKeys(check, url, Sample);

        foreach (bool valid in new[] { false, true })
        {
            var quality = new HostCases.Fixture();
            quality.Host.OpenProvider(url, "quality"); quality.Host.PageLoaded(url);
            var variant = new { playlist = "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/hd.ts\n#EXT-X-ENDLIST", @base = "https://vidsrc.buzz/_stream?id=hd", width = 1920, height = valid ? 1080 : 0, bandwidth = 4000000, codecs = "avc1.640028,mp4a.40.2" };
            var bundle = JsonSerializer.Serialize(new { kind = "stream-capture", generation = quality.Host.State.Generation, playlist = variant.playlist, @base = variant.@base, variants = new[] { variant } });
            quality.Host.ReportMessage(bundle);
            check((quality.Host.State.Mode == HostMode.App) == valid, "native capture rejects invalid rendition dimensions");
            if (!valid) continue;
            quality.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
            quality.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
            check(quality.Surface.Evaluated.Last().Contains("\"variants\":[") && quality.Surface.Evaluated.Last().Contains("\"height\":1080"), "native handoff preserves adaptive renditions");
        }

        // Subtitles: captured during the provider session, labelled on handoff,
        // and claimable only from the trusted app document.
        var s = new HostCases.Fixture();
        const string hostUrl = "https://vidsrc.buzz/embed/movie/1?nativeStream=1";
        s.Host.Initialize(); s.Host.PageLoaded(HostController.AppUrl);
        s.Host.OpenProvider(hostUrl, "capture-1"); s.Host.PageLoaded(hostUrl);
        string Sub(string label, string text, long generation) => JsonSerializer.Serialize(new { kind = "stream-subtitle", generation, label, text });
        string Capture(long generation) => JsonSerializer.Serialize(new { kind = "stream-capture", generation, playlist = "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST", @base = "https://vidsrc.buzz/_stream?id=1" });
        long generation = s.Host.State.Generation;
        s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"capture-1\",\"label\":\"English\"}");
        check(!s.Surface.Evaluated.Any(x => x.Contains("cinesphere-subtitle")), "a provider document cannot claim a subtitle");
        s.Host.ReportMessage(Sub("English", "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nHi\n", generation));
        s.Host.ReportMessage(Sub("Português (BR)", "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nOlá\n", generation));
        s.Host.ReportMessage(Sub("Off", "WEBVTT\n", generation));
        s.Host.ReportMessage(Sub("bad\u0001label", "WEBVTT\n", generation));
        s.Host.ReportMessage(Sub("Old", "WEBVTT\n", generation - 1));
        s.Host.ReportMessage(Capture(generation));
        check(s.Log.Last().Contains("streamReturn=1"), "capture returns to the app with subtitle labels pending");
        s.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        s.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        var delivered = s.Surface.Evaluated.Last(x => x.Contains("cinesphere-stream"));
        check(delivered.Contains("\"subtitles\":[\"English\",\"Português (BR)\"]"), "only valid labels are handed to the app");
        s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"capture-1\",\"label\":\"English\"}");
        check(s.Surface.Evaluated.Any(x => x.Contains("cinesphere-subtitle") && x.Contains("Hi")), "the app can claim a captured subtitle");
        s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"wrong\",\"label\":\"English\"}");
        check(s.Surface.Evaluated.Count(x => x.Contains("cinesphere-subtitle")) == 1, "a wrong launch cannot claim a subtitle");
        s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"capture-1\",\"label\":\"English\"}");
        check(s.Surface.Evaluated.Count(x => x.Contains("cinesphere-subtitle")) == 2, "a subtitle claim can be repeated");
        s.Host.OpenProvider(hostUrl, "capture-2"); s.Host.PageLoaded(hostUrl);
        s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"capture-2\",\"label\":\"English\"}");
        check(s.Surface.Evaluated.Count(x => x.Contains("cinesphere-subtitle")) == 2, "a provider document still cannot claim after reopen");
        s.Host.ReportMessage(Capture(s.Host.State.Generation));
        s.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        s.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"capture-2\",\"label\":\"English\"}");
        check(s.Surface.Evaluated.Count(x => x.Contains("cinesphere-subtitle")) == 2, "reopening a provider clears its subtitle cache");

        var limits = new HostCases.Fixture();
        limits.Host.Initialize(); limits.Host.PageLoaded(HostController.AppUrl);
        limits.Host.OpenProvider(hostUrl, "limits"); limits.Host.PageLoaded(hostUrl);
        long limitGeneration = limits.Host.State.Generation;
        for (int i = 0; i < 65; i++)
            limits.Host.ReportMessage(Sub("L" + i, "WEBVTT\n", limitGeneration));
        limits.Host.ReportMessage(Capture(limitGeneration));
        limits.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        limits.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        var limited = limits.Surface.Evaluated.Last(x => x.Contains("cinesphere-stream"));
        check(limited.Contains("\"L63\"") && !limited.Contains("\"L64\""), "the subtitle cache stops at 64 labels");

        // The cover is injected only for capture-enabled VidSrc launches and its
        // remaining lifetime decreases on every provider poll.
        var cover = new HostCases.Fixture();
        cover.Host.OpenProvider(hostUrl, "cover-1"); cover.Host.PageLoaded(hostUrl);
        var firstCover = cover.Surface.Evaluated.Last(x => x.Contains("cinesphere-stream-cover"));
        check(firstCover.Contains("(95000)"), "a capture launch covers the provider on load");
        cover.Now += 1000;
        cover.Host.Drain();
        var polledCover = cover.Surface.Evaluated.Last(x => x.Contains("cinesphere-stream-cover"));
        check(polledCover.Contains("(94000)"), "the cover lifetime decreases while the capture runs");
        cover.Now += 95000;
        cover.Host.Drain();
        check(cover.Host.State.Mode == HostMode.App && cover.Log.Last().Contains("streamReturn=1"), "capture timeout returns to CineSphere");
        cover.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        check(!cover.Surface.Evaluated.Any(x => x.Contains("new CustomEvent('cinesphere-stream'")), "provider cannot claim a capture failure");
        cover.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        cover.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        var failure = cover.Surface.Evaluated.Last();
        check(failure.Contains("\"failed\":true") && failure.Contains("\"launchId\":\"cover-1\""), "the app receives a launch-bound capture failure");
        cover.Now += 1000;
        cover.Host.Drain();
        cover.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        check(cover.Surface.Evaluated.Count(x => x == failure) == 1, "the capture failure can be claimed only once");

        // The native cover is shown before the provider document can paint, so
        // the provider is never visible before its own overlay is injected.
        var native = new HostCases.Fixture();
        const string artwork = "https://image.tmdb.org/t/p/w1280/movie.jpg";
        native.Remote.SetProviderContext(new HostProviderContext("native-cover", new HostNowPlaying("Movie", null, "movie", null, null, null, false), "movie", 1, null, null, artwork));
        native.Host.OpenProvider(hostUrl, "native-cover");
        check(native.Surface.CoverArtwork == artwork, "native cover uses the artwork belonging to the launching title");
        var coverShown = native.Log.IndexOf("cover:on");
        var providerLoad = native.Log.IndexOf("load:" + hostUrl);
        check(coverShown >= 0 && providerLoad > coverShown, "the native cover is shown before the provider loads");
        native.Host.PageLoaded(hostUrl);
        check(native.Surface.Evaluated.Any(script => script.Contains("movie.jpg")), "web cover receives the same launch artwork");
        check(!native.Log.Skip(coverShown).Contains("cover:off"), "the native cover stays while the provider session runs");
        native.Host.ReturnToApp(HostController.ReturnUrl + "&streamReturn=1");
        check(!native.Log.Skip(coverShown).Contains("cover:off"), "stream handoff keeps cover while app boots");
        native.Host.ReportMessage("{\"kind\":\"stream-player-ready\"}");
        check(!native.Log.Skip(coverShown).Contains("cover:off"), "old provider cannot dismiss app loading cover");
        native.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        native.Host.ReportMessage("{\"kind\":\"stream-player-ready\"}");
        check(native.Log.Last(x => x.StartsWith("cover:")) == "cover:off", "returning to the app removes the native cover");

        check(native.Surface.CoverArtwork == null, "dismissing the cover clears its title artwork");
        var mismatch = new HostCases.Fixture();
        mismatch.Remote.SetProviderContext(new HostProviderContext("old-launch", new HostNowPlaying("Old", null, "movie", null, null, null, false), "movie", 1, null, null, artwork));
        mismatch.Host.OpenProvider(hostUrl, "new-launch");
        check(mismatch.Surface.CoverArtwork == null, "a mismatched launch cannot show the old title's artwork");
        mismatch.Remote.SetProviderContext(new HostProviderContext("second-launch", new HostNowPlaying("Second", null, "movie", null, null, null, false), "movie", 2, null, null, artwork));
        mismatch.Host.OpenProvider(hostUrl, "second-launch");
        check(mismatch.Surface.CoverArtwork == artwork, "switching launch refreshes an already visible native cover");

        var nativeExpired = new HostCases.Fixture();
        nativeExpired.Host.OpenProvider(hostUrl, "native-cover-expiry"); nativeExpired.Host.PageLoaded(hostUrl);
        nativeExpired.Now += 95001; nativeExpired.Host.Drain();
        nativeExpired.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        nativeExpired.Host.ReportMessage("{\"kind\":\"stream-player-ready\"}");
        check(nativeExpired.Log.Last(x => x.StartsWith("cover:")) == "cover:off", "the capture cover clears when the source picker is ready");

        var nativeError = new HostCases.Fixture();
        nativeError.Host.OpenProvider(hostUrl, "native-cover-error"); nativeError.Host.PageLoaded(hostUrl);
        nativeError.Host.PageError(hostUrl, "boom");
        check(nativeError.Host.State.Mode == HostMode.App && nativeError.Log.Last().Contains("streamReturn=1"), "a provider page error returns the capture launch to CineSphere");

        var transparent = new HostCases.Fixture();
        transparent.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1"); transparent.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1");
        transparent.Now += 1000; transparent.Host.Drain();
        check(!transparent.Surface.Evaluated.Any(x => x.Contains("cinesphere-stream-cover")), "the deliberate VidSrc fallback is never covered");
        check(!transparent.Log.Contains("cover:on"), "the deliberate VidSrc fallback never shows the native cover");

        var vidlink = new HostCases.Fixture();
        const string vidlinkUrl = "https://vidlink.pro/movie/1";
        vidlink.Host.OpenProvider(vidlinkUrl, "vidlink-1"); vidlink.Host.PageLoaded(vidlinkUrl);
        vidlink.Now += 1000; vidlink.Host.Drain();
        check(vidlink.Log.Contains("load:" + vidlinkUrl), "VidLink launches through the native host");
        check(!vidlink.Log.Contains("cover:on"), "VidLink never enables the VidSrc capture cover");
        check(!vidlink.Surface.Evaluated.Any(x => x.Contains("cinesphere-stream-cover")), "VidLink never receives the VidSrc capture script");
        vidlink.Host.ReportMessage(Sample(vidlink.Host.State.Generation));
        check(vidlink.Host.State.Mode == HostMode.ProviderActive, "VidLink cannot supply a VidSrc stream capture");

        var cinezo = new HostCases.Fixture();
        cinezo.Host.OpenProvider("https://www.cinezo.st/watch/movie/1", "cinezo-1"); cinezo.Host.PageLoaded("https://www.cinezo.st/watch/movie/1");
        cinezo.Now += 1000; cinezo.Host.Drain();
        check(!cinezo.Surface.Evaluated.Any(x => x.Contains("cinesphere-stream-cover")), "Cinezo is never covered");
        check(!cinezo.Log.Contains("cover:on"), "Cinezo never shows the native cover");
    }

    private static void CheckPlaybackKeys(Action<bool, string> check, string captureUrl, Func<long, string> sample)
    {
        foreach (var (key, code) in new[] { ("MediaPlay", 415), ("MediaPlayPause", 10252) })
        {
            foreach (var mode in new[] { HostMode.ProviderLoading, HostMode.ProviderActive })
            {
                var capture = new HostCases.Fixture();
                capture.Host.OpenProvider(captureUrl, "key-timeout");
                if (mode == HostMode.ProviderActive)
                {
                    capture.Host.PageLoaded(captureUrl);
                    capture.Host.Drain();
                    capture.Host.PageLoaded(captureUrl);
                }
                long generation = capture.Host.State.Generation;
                int loads = capture.Log.Count(entry => entry == "load:" + captureUrl);
                capture.Now += 94999;
                capture.Host.HandleKey(key, code, true);
                capture.Host.Drain();
                check(capture.Host.State.Mode == mode && capture.Host.State.Generation == generation &&
                    capture.Log.Count(entry => entry == "load:" + captureUrl) == loads, $"{key} preserves the original capture in {mode}");
                capture.Now += 1;
                capture.Host.Drain();
                check(capture.Host.State.Mode == HostMode.App && capture.Log.Last().Contains("streamReturn=1"), $"{key} keeps the original capture deadline in {mode}");
            }

            var handoff = new HostCases.Fixture();
            handoff.Host.OpenProvider(captureUrl, "key-handoff");
            handoff.Host.PageLoaded(captureUrl);
            long captureGeneration = handoff.Host.State.Generation;
            handoff.Host.HandleKey(key, code, true);
            handoff.Host.ReportMessage(sample(captureGeneration));
            check(handoff.Host.State.Mode == HostMode.App && handoff.Log.Last().Contains("streamReturn=1"), $"{key} preserves a valid stream handoff");

            var provider = new HostCases.Fixture();
            const string providerUrl = "https://vidsrc.buzz/embed/movie/1";
            provider.Host.OpenProvider(providerUrl);
            provider.Host.PageLoaded(providerUrl);
            long providerGeneration = provider.Host.State.Generation;
            provider.Host.HandleKey(key, code, true);
            check(provider.Host.State.Mode == HostMode.ProviderLoading && provider.Host.State.Generation > providerGeneration &&
                provider.Log.Count(entry => entry == "load:" + providerUrl) == 2, $"{key} reloads ordinary provider playback");
        }

        var back = new HostCases.Fixture();
        back.Host.OpenProvider(captureUrl, "key-back");
        back.Host.HandleKey("Escape", 10009, true);
        check(back.Host.State.Mode == HostMode.App && back.Log.Last() == "load:" + HostController.ReturnUrl, "Back returns to CineSphere during native capture");
    }
}
