using System.Text.Json;
using CineSphere.Direct;
using CineSphere.Direct.Host;

internal static class PlaybackDiagnosticsCases
{
    public static async Task Run(Action<bool,string> check)
    {
        var records=new List<PlaybackDiagnostic>();
        var session=new PlaybackDiagnosticSession(records.Add);
        string Sample(string launch="diagnostic-launch",int frames=0,int width=0,string state="playing")=>JsonSerializer.Serialize(new {kind="stream-telemetry",launchId=launch,state,time=2.5,duration=100,width,height=width==0?0:480,decodedFrames=frames});
        session.Start("vidlink.pro",true,"diagnostic-launch",10);
        check(records.Last().Provider==PlaybackProvider.VidLink && records.Last().Transport==PlaybackTransport.Dash, "diagnostics derive VidLink/DASH from native launch");
        session.Observe(Sample(),10);
        check(records.Count==1,"unclaimed app telemetry is ignored");
        session.Capture(PlaybackTransport.Dash,10);session.Claim(11);
        session.Observe(Sample(),11);
        check(records.Last().Stage==PlaybackStage.PlayingNoVideo,"an advancing audio timeline is not decoded-video evidence");
        session.Observe(Sample(frames:120,width:1150),11);
        check(records.Last().Stage==PlaybackStage.VideoDecoded && records.Last().Width==1150 && records.Last().DecodedFrames==120,"decoded frame evidence retains provider and transport");
        session.Observe(Sample(state:"buffering"),11);
        check(records.Last().Stage.ToString()=="Buffering","buffer starvation is retained as a distinct playback transition");
        session.Observe(Sample(state:"seeking"),11);
        check(records.Last().Stage.ToString()=="Seeking","seek transitions retain the target position immediately");
        var count=records.Count;
        session.Observe(Sample("old-launch",120,1150),11);
        session.Observe("[]",11);
        session.Observe("{\"kind\":\"stream-telemetry\",\"launchId\":\"diagnostic-launch\",\"time\":\"secret\"}",11);
        session.Observe(Sample(frames:-1,width:1150),11);
        session.Observe(JsonSerializer.Serialize(new {launchId="diagnostic-launch",state="error",errorCode="https://private.invalid/error",time=2,duration=100,width=0,height=0}),11);
        check(records.Count==count,"stale, malformed, negative counters and free-form errors are ignored");
        session.Observe(JsonSerializer.Serialize(new {launchId="diagnostic-launch",state="playing",time=3,duration=100,width=1150,height=480,decodedFrames=(int?)null,presentedFrames=15}),11);
        check(records.Last().Stage==PlaybackStage.VideoFramesPresented,"presented frames are distinguished from a decoded-frame API counter");
        session.Start("vidsrc.buzz",false,"new-launch",12);
        check(records.Last().Provider==PlaybackProvider.VidSrc && records.Last().Transport==PlaybackTransport.Web,"explicit web fallback has the correct provider and transport");
        session.Observe(Sample(),12);
        check(records.Last().Stage==PlaybackStage.WebOpen,"old stream observations cannot overwrite a new launch");
        string directory=Path.Combine(Path.GetTempPath(),"playback-diagnostics-"+Guid.NewGuid());
        try
        {
            using(var journal=new CrashJournal(directory,()=>new {active=true}))
            {
                var persistent=new PlaybackDiagnosticSession(journal.RecordPlayback);
                persistent.Start("vidlink.pro",true,"private-launch-token",1);persistent.Capture(PlaybackTransport.Dash,1);persistent.Claim(2);
                string Metrics(int frames)=>JsonSerializer.Serialize(new {kind="stream-telemetry",launchId="private-launch-token",state="playing",time=10,duration=100,width=1920,height=1080,decodedFrames=frames,provider="https://secret.invalid/source?token=private"});
                for(var i=1;i<=50;i++){persistent.Observe(Metrics(i),2);journal.Record("navigation-key");}
                var snapshot=JsonSerializer.SerializeToElement(journal.Snapshot()).GetProperty("current").GetProperty("playback");
                check(snapshot.GetProperty("history").GetArrayLength()==4,"unchanged playback samples and navigation keys do not erase source transitions");
                check(snapshot.GetProperty("latest").GetProperty("decodedFrames").GetInt32()==50,"diagnostics expose the latest decoded frame counter");
                var text=snapshot.GetRawText();check(!text.Contains("private")&&!text.Contains("https://")&&!text.Contains("launchId"),"diagnostics never serialize arbitrary source text or launch IDs");
                persistent.Release(2);
                var released=JsonSerializer.SerializeToElement(journal.Snapshot()).GetProperty("current").GetProperty("playback").GetProperty("latest");
                check(released.GetProperty("stage").GetString()=="Released" && released.GetProperty("decodedFrames").ValueKind==JsonValueKind.Number && released.GetProperty("decodedFrames").GetInt32()==50,"release preserves final observed frame metrics for later inspection");
                check(released.GetProperty("metricsAt").GetString()==snapshot.GetProperty("latest").GetProperty("at").GetString(),"release retains the observation timestamp rather than inventing a fresh measurement");
                for(var i=0;i<40;i++)persistent.Start("vidlink.pro",true,"bounded-attempt-"+i,3);
                var bounded=JsonSerializer.SerializeToElement(journal.Snapshot()).GetProperty("current").GetProperty("playback");
                check(bounded.GetProperty("history").GetArrayLength()==32,"playback history keeps at most 32 transitions");
                await journal.FlushAsync();
            }
            using var reopened=new CrashJournal(directory,()=>new {active=true});
            var previous=JsonSerializer.SerializeToElement(reopened.Snapshot()).GetProperty("previous").GetProperty("playback");
            check(previous.GetProperty("latest").GetProperty("provider").GetString()=="vidlink", "playback source evidence survives journal reload");
        }
        finally { try{Directory.Delete(directory,true);}catch{} }
    }
}
