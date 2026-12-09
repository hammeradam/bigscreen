using System.Text.Json;
using CineSphere.Direct.Host;
internal static class VidyCaptureCases
{
 public static void Run(Action<bool,string> check)
 {
  var events=new List<PlaybackDiagnostic>();var f=new HostCases.Fixture(events.Add);const string url="https://www.vidy.st/movie/693134?nativeStream=1";
  f.Host.OpenProvider(url,"vidy-1");f.Host.PageLoaded(url);
  string Sample(long generation)=>JsonSerializer.Serialize(new {kind="vidy-hls-capture",generation,manifest=VidyHlsRelayCases.Manifest,@base=VidyHlsRelayCases.Base});
  f.Host.ReportMessage(JsonSerializer.Serialize(new {kind="vidy-capture-diagnostic",generation=f.Host.State.Generation,errorCode="capture-source"}));
  check(events.Last().Failure?.ToString()=="CaptureSourceUnproven","Vidy capture retry retains bounded source failure");
  int diagnosticCount=events.Count;
  foreach(var report in new[]{new {generation=f.Host.State.Generation-1,errorCode="capture-source"},new {generation=f.Host.State.Generation,errorCode="https://secret.invalid/token"}})
   f.Host.ReportMessage(JsonSerializer.Serialize(new {kind="vidy-capture-diagnostic",report.generation,report.errorCode}));
  f.Host.ReportMessage("{\"kind\":\"vidy-capture-diagnostic\",\"generation\":\"invalid\",\"errorCode\":\"capture-source\"}");
  check(events.Count==diagnosticCount,"Vidy capture ignores stale and free-form diagnostics");
  f.Host.ReportMessage(Sample(f.Host.State.Generation-1));check(f.Host.State.Mode==HostMode.ProviderActive,"stale Vidy capture ignored");
  f.Host.ReportMessage(Sample(f.Host.State.Generation));check(f.Host.State.Mode==HostMode.App,"Vidy returns to app after registered HLS");
  f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");check(!f.Surface.Evaluated.Any(x=>x.Contains("new CustomEvent('cinesphere-stream'")),"provider cannot claim Vidy");
  f.Host.PageLoaded(HostController.ReturnUrl+"&streamReturn=1");f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
  var delivery=f.Surface.Evaluated.Last(x=>x.Contains("new CustomEvent('cinesphere-stream'"));
  check(delivery.Contains("hls-fmp4")&&delivery.Contains("/tv/vidy/")&&delivery.Contains("\"provider\":\"vidy\"")&&!delivery.Contains("goldenkite"),"Vidy handoff is opaque and correctly attributed");
  f.Host.ReportMessage(JsonSerializer.Serialize(new {kind="stream-telemetry",launchId="vidy-1",state="playing",time=2,duration=6,width=1920,height=1080,decodedFrames=40}));
  check(events.Last().Provider.ToString()=="Vidy"&&events.Last().Transport.ToString()=="HlsFmp4"&&events.Last().Stage==PlaybackStage.VideoDecoded,"Vidy decoding diagnostics are distinct");
  foreach(var cdnHost in new[]{"emptytower.top","greenkite.top","new-vidy-cdn.example"})
  {
   var cdnEvents=new List<PlaybackDiagnostic>();var cdn=new HostCases.Fixture(cdnEvents.Add);
   cdn.Host.OpenProvider(url,"vidy-cdn");cdn.Host.PageLoaded(url);
   cdn.Host.ReportMessage(JsonSerializer.Serialize(new {kind="vidy-hls-capture",generation=cdn.Host.State.Generation,manifest=VidyHlsRelayCases.Manifest.Replace("limesail.top",cdnHost),@base=VidyHlsRelayCases.Base}));
   check(cdn.Host.State.Mode==HostMode.App && cdnEvents.Any(e=>e.Stage==PlaybackStage.Captured) && !cdnEvents.Any(e=>e.Stage==PlaybackStage.CaptureRejected),"Vidy observed CDN handoff returns to app instead of CaptureRejected");
  }
  var tsEvents=new List<PlaybackDiagnostic>();var ts=new HostCases.Fixture(tsEvents.Add);
  ts.Host.OpenProvider(url,"vidy-ts");ts.Host.PageLoaded(url);
  const string tsBase="https://media.example/fine/master.m3u8";
  const string tsManifest="#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"a\",NAME=\"English\",DEFAULT=YES,URI=\"audio\"\n#EXT-X-STREAM-INF:BANDWIDTH=700000,RESOLUTION=1280x648,AUDIO=\"a\"\nvideo\n";
  const string tsMedia="#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:10,\nsegment.ts\n#EXT-X-ENDLIST\n";
  ts.Host.ReportMessage(JsonSerializer.Serialize(new {kind="vidy-hls-capture",generation=ts.Host.State.Generation,manifest=tsManifest,@base=tsBase,playlists=new[]{new {@base="https://media.example/fine/video",manifest=tsMedia},new {@base="https://media.example/fine/audio",manifest=tsMedia}}}));
  check(ts.Host.State.Mode==HostMode.App && tsEvents.Any(e=>e.Stage==PlaybackStage.Captured && e.Transport==PlaybackTransport.Hls),"Vidy captures TS video with separate default audio");
  var malformed=new HostCases.Fixture();malformed.Host.OpenProvider(url,"malformed");malformed.Host.PageLoaded(url);
  malformed.Host.ReportMessage(JsonSerializer.Serialize(new {kind="vidy-hls-capture",generation=malformed.Host.State.Generation,manifest=tsManifest,@base=tsBase,playlists=new object[]{new {invalid=true},new {invalid=true}}}));
  check(malformed.Host.State.Mode==HostMode.App && malformed.Log.Last().Contains("streamReturn=1"),"malformed Vidy bundle returns to the app for another source");
  var fallback=new HostCases.Fixture();const string web="https://www.vidy.st/movie/1";fallback.Host.OpenProvider(web,"fallback");fallback.Host.PageLoaded(web);fallback.Host.ReportMessage(Sample(fallback.Host.State.Generation));check(fallback.Host.State.Mode==HostMode.ProviderActive,"Vidy fallback cannot recapture");
 }
}
