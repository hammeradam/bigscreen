using System;
using System.Text.Json;
namespace CineSphere.Direct.Host;

public enum PlaybackProvider { VidSrc, VidLink, Cinezo, Vidy }
public enum PlaybackTransport { Web, Hls, Dash, HlsFmp4 }
public enum PlaybackStage { CaptureRequested, WebOpen, Captured, Claimed, Loading, PlayingNoVideo, VideoPresent, VideoFramesPresented, VideoDecoded, Paused, Ended, Error, Released, CaptureRejected, CaptureTimeout, ProviderError, HandoffExpired, Buffering, Seeking, CaptureRetry }
public enum PlaybackFailure { UnsupportedCodec, StartupTimeout, MediaError, StreamError, NetworkError, CaptureQualityUnavailable, CaptureSourceUnproven, CaptureFormatUnsupported, CaptureFetchFailed }
// Every text value is an enum supplied by native code. Never retain the input
// message, page text, source URL, error message or private launch identifier.
public sealed record PlaybackDiagnostic(DateTimeOffset At, long Attempt, long Generation, PlaybackProvider Provider, PlaybackTransport Transport, PlaybackStage Stage, double? Position = null, double? Duration = null, int? Width = null, int? Height = null, int? DecodedFrames = null, PlaybackFailure? Failure = null, int? PresentedFrames = null, DateTimeOffset? MetricsAt = null)
{
    public object Snapshot() => new { at=At,attempt=Attempt,generation=Generation,provider=Provider.ToString().ToLowerInvariant(),transport=Transport==PlaybackTransport.HlsFmp4?"hls-fmp4":Transport.ToString().ToLowerInvariant(),stage=Stage.ToString(),position=Position,duration=Duration,width=Width,height=Height,decodedFrames=DecodedFrames,presentedFrames=PresentedFrames,metricsAt=MetricsAt??(Position.HasValue?At:(DateTimeOffset?)null),failure=Failure?.ToString() };
}
internal sealed class PlaybackDiagnosticSession
{
    private readonly Action<PlaybackDiagnostic> record;
    private PlaybackProvider provider;
    private PlaybackTransport transport;
    private string? launchId;
    private bool claimed;
    private long attempt;
    public PlaybackDiagnosticSession(Action<PlaybackDiagnostic>? record) { this.record=record??(_=>{}); }
    public void Start(string host,bool capture,string? launch,long generation)
    {
        provider=host switch {"vidsrc.buzz"=>PlaybackProvider.VidSrc,"vidlink.pro"=>PlaybackProvider.VidLink,"www.vidy.st"=>PlaybackProvider.Vidy,"www.cinezo.st"=>PlaybackProvider.Cinezo,_=>throw new ArgumentException("Unsupported provider")};
        transport=capture ? provider==PlaybackProvider.Vidy?PlaybackTransport.HlsFmp4:provider==PlaybackProvider.VidLink?PlaybackTransport.Dash:PlaybackTransport.Hls : PlaybackTransport.Web;
        launchId=launch;claimed=false;attempt++;
        Mark(capture?PlaybackStage.CaptureRequested:PlaybackStage.WebOpen,generation);
    }
    public void Capture(PlaybackTransport kind,long generation) { transport=kind;Mark(PlaybackStage.Captured,generation); }
    public void Claim(long generation) { claimed=true;Mark(PlaybackStage.Claimed,generation); }
    public void Release(long generation) { if(!claimed)return;Mark(PlaybackStage.Released,generation);claimed=false; }
    public void Mark(PlaybackStage stage,long generation) { if(attempt>0)record(new(DateTimeOffset.UtcNow,attempt,generation,provider,transport,stage)); }
    public void ObserveCapture(string message,long generation)
    {
        if(claimed||provider!=PlaybackProvider.Vidy||attempt==0||message.Length>2048)return;
        try
        {
            using var document=JsonDocument.Parse(message);var root=document.RootElement;
            if(root.ValueKind!=JsonValueKind.Object||!root.TryGetProperty("generation",out var gen)||gen.ValueKind!=JsonValueKind.Number||!gen.TryGetInt64(out long observed)||observed!=generation||!Text(root,"errorCode",out var code))return;
            PlaybackFailure? failure=code switch {"capture-quality"=>PlaybackFailure.CaptureQualityUnavailable,"capture-source"=>PlaybackFailure.CaptureSourceUnproven,"capture-format"=>PlaybackFailure.CaptureFormatUnsupported,"capture-network"=>PlaybackFailure.CaptureFetchFailed,_=>null};
            if(failure.HasValue)record(new(DateTimeOffset.UtcNow,attempt,generation,provider,transport,PlaybackStage.CaptureRetry,Failure:failure));
        }
        catch(JsonException) { }
    }
    public void Observe(string message,long generation)
    {
        if(!claimed||launchId==null||message.Length>2048)return;
        try
        {
            using var document=JsonDocument.Parse(message);var root=document.RootElement;
            if(root.ValueKind!=JsonValueKind.Object||!Text(root,"launchId",out var launch)||launch!=launchId||!Text(root,"state",out var state))return;
            if(!Number(root,"time",out var time)||!Number(root,"duration",out var duration)||time>86400||duration>86400||duration>0&&time>duration+2||!Integer(root,"width",8192,out var width)||!Integer(root,"height",8192,out var height))return;
            int? frames=null;
            if(root.TryGetProperty("decodedFrames",out var counter)&&counter.ValueKind!=JsonValueKind.Null)
            { if(counter.ValueKind!=JsonValueKind.Number||!counter.TryGetInt32(out var count)||count<0)return;frames=count; }
            int? presented=null;
            if(root.TryGetProperty("presentedFrames",out var rendered)&&rendered.ValueKind!=JsonValueKind.Null)
            { if(rendered.ValueKind!=JsonValueKind.Number||!rendered.TryGetInt32(out var count)||count<0)return;presented=count; }
            PlaybackStage stage;
            switch(state)
            {
                case "loading":stage=PlaybackStage.Loading;break;
                case "buffering":stage=PlaybackStage.Buffering;break;
                case "seeking":stage=PlaybackStage.Seeking;break;
                case "playing":stage=width>0&&height>0 ? frames>0?PlaybackStage.VideoDecoded:presented>0?PlaybackStage.VideoFramesPresented:frames==null&&presented==null?PlaybackStage.VideoPresent:PlaybackStage.PlayingNoVideo : PlaybackStage.PlayingNoVideo;break;
                case "paused":stage=PlaybackStage.Paused;break;
                case "ended":stage=PlaybackStage.Ended;break;
                case "error":stage=PlaybackStage.Error;break;
                default:return;
            }
            PlaybackFailure? failure=null;
            if(state=="error")
            {
                if(!Text(root,"errorCode",out var code))return;
                failure=code switch {"unsupported-codec"=>PlaybackFailure.UnsupportedCodec,"startup-timeout"=>PlaybackFailure.StartupTimeout,"media-error"=>PlaybackFailure.MediaError,"stream-error"=>PlaybackFailure.StreamError,"network-error"=>PlaybackFailure.NetworkError,_=>null};
                if(failure==null)return;
            }
            record(new(DateTimeOffset.UtcNow,attempt,generation,provider,transport,stage,Math.Round(time,3),Math.Round(duration,3),width,height,frames,failure,presented));
        }
        catch(JsonException) { }
    }
    private static bool Text(JsonElement root,string key,out string value) { value="";if(!root.TryGetProperty(key,out var item)||item.ValueKind!=JsonValueKind.String)return false;value=item.GetString()??"";return true; }
    private static bool Number(JsonElement root,string key,out double value) {value=0;return root.TryGetProperty(key,out var item)&&item.ValueKind==JsonValueKind.Number&&item.TryGetDouble(out value)&&double.IsFinite(value)&&value>=0;}
    private static bool Integer(JsonElement root,string key,int max,out int value) {value=0;return root.TryGetProperty(key,out var item)&&item.ValueKind==JsonValueKind.Number&&item.TryGetInt32(out value)&&value>=0&&value<=max;}
}
