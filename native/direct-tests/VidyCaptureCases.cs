using System.Text.Json;
using CineSphere.Direct.Host;
internal static class VidyCaptureCases
{
 public static void Run(Action<bool,string> check)
 {
  var events=new List<PlaybackDiagnostic>();var f=new HostCases.Fixture(events.Add);const string url="https://www.vidy.st/movie/693134?nativeStream=1";
  f.Host.OpenProvider(url,"vidy-1");f.Host.PageLoaded(url);
  string Sample(long generation)=>JsonSerializer.Serialize(new {kind="vidy-hls-capture",generation,manifest=VidyHlsRelayCases.Manifest,@base=VidyHlsRelayCases.Base});
  f.Host.ReportMessage(Sample(f.Host.State.Generation-1));check(f.Host.State.Mode==HostMode.ProviderActive,"stale Vidy capture ignored");
  f.Host.ReportMessage(Sample(f.Host.State.Generation));check(f.Host.State.Mode==HostMode.App,"Vidy returns to app after registered HLS");
  f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");check(!f.Surface.Evaluated.Any(x=>x.Contains("new CustomEvent('cinesphere-stream'")),"provider cannot claim Vidy");
  f.Host.PageLoaded(HostController.ReturnUrl+"&streamReturn=1");f.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
  var delivery=f.Surface.Evaluated.Last(x=>x.Contains("new CustomEvent('cinesphere-stream'"));
  check(delivery.Contains("hls-fmp4")&&delivery.Contains("/tv/vidy/")&&delivery.Contains("\"provider\":\"vidy\"")&&!delivery.Contains("goldenkite"),"Vidy handoff is opaque and correctly attributed");
  f.Host.ReportMessage(JsonSerializer.Serialize(new {kind="stream-telemetry",launchId="vidy-1",state="playing",time=2,duration=6,width=1920,height=1080,decodedFrames=40}));
  check(events.Last().Provider.ToString()=="Vidy"&&events.Last().Transport.ToString()=="HlsFmp4"&&events.Last().Stage==PlaybackStage.VideoDecoded,"Vidy decoding diagnostics are distinct");
  var fallback=new HostCases.Fixture();const string web="https://www.vidy.st/movie/1";fallback.Host.OpenProvider(web,"fallback");fallback.Host.PageLoaded(web);fallback.Host.ReportMessage(Sample(fallback.Host.State.Generation));check(fallback.Host.State.Mode==HostMode.ProviderActive,"Vidy fallback cannot recapture");
 }
}
