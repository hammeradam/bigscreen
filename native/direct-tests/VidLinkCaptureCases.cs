using System.Text.Json;
using CineSphere.Direct.Host;

internal static class VidLinkCaptureCases
{
    private const string Manifest = "<MPD xmlns='urn:mpeg:dash:schema:mpd:2011' type='static' mediaPresentationDuration='PT30S'><Period><AdaptationSet mimeType='video/mp4'><Representation id='0' codecs='hev1.1.6.L90.90' width='1150' height='480' bandwidth='350000'><SegmentTemplate initialization='init-stream$RepresentationID$.m4s' media='chunk-stream$RepresentationID$-$Number%05d$.m4s' timescale='1'><SegmentTimeline><S t='0' d='10' r='2'/></SegmentTimeline></SegmentTemplate></Representation></AdaptationSet></Period></MPD>";
    public static void Run(Action<bool,string> check)
    {
        var diagnostics = new List<PlaybackDiagnostic>();
        var f = new HostCases.Fixture(diagnostics.Add);
        const string url = "https://vidlink.pro/movie/693134?nativeStream=1";
        f.Host.OpenProvider(url, "vidlink-dash-1"); f.Host.PageLoaded(url);
        check(f.Log.Contains("cover:on"), "VidLink capture is covered before loading");
        f.Host.ReportMessage("{\"kind\":\"dash-capture\",\"generation\":\"invalid\"}");
        check(f.Host.State.Mode == HostMode.ProviderActive, "malformed DASH generation is ignored without throwing");
        string Sample(long generation) => JsonSerializer.Serialize(new {kind="dash-capture",generation,manifest=Manifest,@base="https://surge.flooderrr.store/sacdn/dash/sample/index_web.mpd"});
        f.Host.ReportMessage(Sample(f.Host.State.Generation - 1));
        check(f.Host.State.Mode == HostMode.ProviderActive, "stale DASH capture cannot return to app");
        f.Host.ReportMessage(Sample(f.Host.State.Generation));
        check(f.Host.State.Mode == HostMode.App && f.Log.Last().Contains("streamReturn=1"), "VidLink DASH capture returns to app");
        f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        check(!f.Surface.Evaluated.Any(s=>s.Contains("new CustomEvent('cinesphere-stream'")), "provider document cannot claim DASH handoff");
        f.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        f.Host.ReportMessage(JsonSerializer.Serialize(new {kind="stream-telemetry",launchId="vidlink-dash-1",state="playing",time=5,duration=30,width=1150,height=480,decodedFrames=100}));
        check(diagnostics.Last().Stage==PlaybackStage.VideoDecoded && diagnostics.Last().Provider==PlaybackProvider.VidLink && diagnostics.Last().Transport==PlaybackTransport.Dash,"trusted claimed app reports decoded VidLink DASH evidence");
        var delivery=f.Surface.Evaluated.Last(s=>s.Contains("new CustomEvent('cinesphere-stream'"));
        check(delivery.Contains("\"transport\":\"dash\"") && delivery.Contains("\"provider\":\"vidlink\"") && delivery.Contains("/tv/stream/") && delivery.Contains("hev1.1.6.L90.90"), "DASH handoff contains registered app route and distinct provider");
        check(!delivery.Contains("surge.flooderrr.store"), "DASH handoff does not expose upstream addresses");
        f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        check(f.Surface.Evaluated.Count(s=>s.Contains("new CustomEvent('cinesphere-stream'"))==1, "DASH handoff is one shot");
        f.Host.ReportMessage("[{\"kind\":\"stream-release\",\"launchId\":\"vidlink-dash-1\"}]");
        check(f.Host.State.Mode == HostMode.App, "malformed stream release is ignored without throwing");
        var fallback=new HostCases.Fixture();fallback.Host.OpenProvider("https://vidlink.pro/movie/1", "fallback");fallback.Host.PageLoaded("https://vidlink.pro/movie/1");fallback.Host.ReportMessage(Sample(fallback.Host.State.Generation));
        check(fallback.Host.State.Mode==HostMode.ProviderActive && !fallback.Log.Contains("cover:on"), "VidLink web fallback never captures DASH");
        var wrong=new HostCases.Fixture();wrong.Host.OpenProvider("https://vidsrc.buzz/embed/movie/1?nativeStream=1", "wrong");wrong.Host.PageLoaded("https://vidsrc.buzz/embed/movie/1?nativeStream=1");wrong.Host.ReportMessage(Sample(wrong.Host.State.Generation));
        check(wrong.Host.State.Mode==HostMode.ProviderActive, "VidSrc cannot register a VidLink DASH stream");
        var hostile=new HostCases.Fixture();hostile.Host.OpenProvider(url,"bad");hostile.Host.PageLoaded(url);hostile.Host.ReportMessage(Sample(hostile.Host.State.Generation).Replace("surge.flooderrr.store", "127.0.0.1"));
        check(hostile.Host.State.Mode==HostMode.App, "rejected local DASH resources return the capture launch to the app");
        hostile.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
        hostile.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
        var rejected = hostile.Surface.Evaluated.Last();
        check(rejected.Contains("\"failed\":true") && !rejected.Contains("/tv/stream/"), "rejected DASH capture delivers a failure without a relay URL");
    }
}
