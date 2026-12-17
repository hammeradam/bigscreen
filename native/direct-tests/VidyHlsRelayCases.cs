using CineSphere.Direct.Host;
using System.Net;
using System.Text;
internal static class VidyHlsRelayCases
{
    internal const string Base = "https://moon.goldenkite.top/vd/sample/index.m3u8?s=sample";
    internal const string Manifest = "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:6\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-MAP:URI=\"https://limesail.top/vd/sample/init.mp4\"\n#EXTINF:6,\nhttps://limesail.top/vd/sample/seg-1.m4s\n#EXT-X-ENDLIST\n";
    private sealed class Handler : HttpMessageHandler
    {
        public readonly List<HttpRequestMessage> Requests = new();
        public Func<HttpRequestMessage,CancellationToken,Task<HttpResponseMessage>>? Reply;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage r,CancellationToken c)
        { Requests.Add(r); return Reply?.Invoke(r,c) ?? Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[]{0,0,0,12,102,116,121,112})}); }
    }
    public static async Task Run(Action<bool,string> check)
    {
        var now=DateTimeOffset.UtcNow;var handler=new Handler();using var relay=new VidyHlsRelay(()=>now,handler);
        check(relay.Register(Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-VERSION:7\n#EXT-X-ALLOW-CACHE:YES"),Base,"cache").Path.EndsWith("manifest.m3u8"),"Vidy accepts observed inert ALLOW-CACHE hint");
        // Observed init/media hosts: tv/84773/2/5 and movie/687163 respectively.
        foreach(var cdn in new[]{"emptytower.top","greenkite.top","new-vidy-cdn.example"})
        {
            var cdnRegistration=relay.Register(Manifest.Replace("limesail.top",cdn),Base.Replace("moon.goldenkite.top",cdn),"cdn");
            var cdnManifest=Encoding.UTF8.GetString((await relay.TryReadAsync(cdnRegistration.Path,CancellationToken.None))!.Body);
            var cdnResource=cdnManifest.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
            check((await relay.TryReadAsync(cdnResource,CancellationToken.None))!.Status==200 && handler.Requests.Last().RequestUri!.Host==cdn,"Vidy relays observed CDN fragments");
            check(!cdnManifest.Contains(cdn),"Vidy CDN addresses remain opaque to app");
        }
        handler.Requests.Clear();
        var registration=relay.Register(Manifest,Base,"launch");
        var manifest=await relay.TryReadAsync(registration.Path,CancellationToken.None);
        var text=Encoding.UTF8.GetString(manifest!.Body);
        check(manifest.Status==200 && text.Contains("#EXT-X-MAP:URI=\"/tv/vidy/") && !text.Contains("goldenkite") && !text.Contains("limesail"),"Vidy rewrites map and media to opaque resources");
        var map=System.Text.RegularExpressions.Regex.Match(text,"URI=\"([^\"]+)\"").Groups[1].Value;
        var segment=text.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
        var bytes=await relay.TryReadAsync(segment,CancellationToken.None);
        check(bytes!.Status==200 && bytes.Body.SequenceEqual(new byte[]{0,0,0,12,102,116,121,112}),"Vidy relay preserves fMP4 bytes");
        check(handler.Requests.Single().Headers.Referrer?.AbsoluteUri=="https://www.vidy.st/" && !handler.Requests.Single().Headers.Contains("Cookie"),"Vidy uses proven fixed Referer without cookies");
        foreach(var bad in new[]{Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-KEY:METHOD=AES-128,URI=\"secret\""),Manifest.Replace("#EXT-X-ENDLIST", ""),Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-BYTERANGE:12@0"),Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-MEDIA:TYPE=AUDIO,URI=\"audio\""),Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-UNKNOWN:URI=\"secret\""),Manifest.Replace("limesail.top","127.0.0.1"),Manifest.Replace("limesail.top","10.0.0.1"),Manifest.Replace("limesail.top","169.254.169.254"),Manifest.Replace("limesail.top","[::1]"),Manifest.Replace("https://limesail.top","http://media.example"),Manifest.Replace("limesail.top","media.example:444"),Manifest.Replace("limesail.top","user:pass@media.example"),Manifest.Replace("limesail.top/vd/","limesail.top/private/"),Manifest.Replace("#EXTINF:6,","#EXTINF:86401,"),Manifest.Replace("#EXT-X-MAP:","#EXT-X-MAP:BYTERANGE=\"10@0\",")})
        {bool rejected=false;try{relay.Register(bad,Base,"launch");}catch(ArgumentException){rejected=true;}check(rejected,"Vidy rejects unsupported manifest/resource");}
        using(var publicOnly=new VidyHlsRelay())
        {
            var local=publicOnly.Register(Manifest.Replace("limesail.top","localhost"),Base,"dns");
            var body=Encoding.UTF8.GetString((await publicOnly.TryReadAsync(local.Path,CancellationToken.None))!.Body);
            var resource=body.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
            check((await publicOnly.TryReadAsync(resource,CancellationToken.None))!.Status==502,"Vidy real connector rejects DNS names resolving only to local addresses");
        }
        check(await relay.TryReadAsync(registration.Path+"?url=x",CancellationToken.None)==null,"Vidy query cannot select upstream");
        handler.Reply=(r,c)=>Task.FromResult(r.RequestUri!.Host=="limesail.top"
            ? new HttpResponseMessage(HttpStatusCode.Redirect){Headers={Location=new Uri("https://another-media.example/vd/sample/init.mp4")}}
            : new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[]{1,2,3})});
        check((await relay.TryReadAsync(map,CancellationToken.None))!.Status==200 && handler.Requests.Last().RequestUri!.Host=="another-media.example","Vidy follows validated HTTPS redirects to new media hosts");
        handler.Reply=(r,c)=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.Redirect){Headers={Location=new Uri("https://127.0.0.1/vd/private")}});
        check((await relay.TryReadAsync(map,CancellationToken.None))!.Status==502,"Vidy validates every redirect");
        handler.Reply=(r,c)=>{var response=new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[1])};response.Content.Headers.ContentLength=33554433;return Task.FromResult(response);};
        check((await relay.TryReadAsync(map,CancellationToken.None))!.Status==502,"Vidy rejects oversized resource");
        handler.Reply=(r,c)=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[17289212])});
        var large=await relay.TryReadAsync(segment,CancellationToken.None);
        check(large!.Status==200 && large.Body.Length==17289212,"Vidy accepts observed Tulsa 4K fragment above 16 MiB");
        const string tsRoot="https://media.example/fine/master.m3u8";
        const string tsMaster="#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"a\",NAME=\"English\",DEFAULT=YES,URI=\"audio\"\n#EXT-X-STREAM-INF:BANDWIDTH=700000,AUDIO=\"a\"\nvideo\n";
        const string tsBody="#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:10,\nsegment.ts\n#EXT-X-ENDLIST\n";
        var tsChildren=new[]{new VidyHlsPlaylist("https://media.example/fine/video",tsBody),new VidyHlsPlaylist("https://media.example/fine/audio",tsBody)};
        var tsItem=relay.Register(tsMaster,tsRoot,"ts",tsChildren);
        string tsText=Encoding.UTF8.GetString((await relay.TryReadAsync(tsItem.Path,CancellationToken.None))!.Body);
        check(tsText.Contains("audio.m3u8")&&tsText.Contains("video.m3u8")&&!tsText.Contains("media.example"),"TS master retains separate audio using opaque child paths");
        string tsPrefix=tsItem.Path.Replace("manifest.m3u8","");
        foreach(var child in new[]{"audio.m3u8","video.m3u8"})
        {
            string body=Encoding.UTF8.GetString((await relay.TryReadAsync(tsPrefix+child,CancellationToken.None))!.Body);
            string resource=body.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
            var media=await relay.TryReadAsync(resource,CancellationToken.None);
            check(media!.Status==200&&media.ContentType=="video/mp2t"&&!body.Contains("media.example"),"TS child playlists and segments are relayable and opaque");
        }
        foreach(var children in new[]{new[]{tsChildren[0]},new[]{tsChildren[0],tsChildren[0]},new[]{tsChildren[0],tsChildren[1] with {Manifest=tsBody.Replace("#EXTINF:10,","#EXT-X-KEY:METHOD=AES-128,URI=\"secret\"\n#EXTINF:10,")}},new[]{tsChildren[0],tsChildren[1] with {Manifest=tsBody.Replace("segment.ts","https://127.0.0.1/fine/private")}}})
        {bool rejected=false;try{relay.Register(tsMaster,tsRoot,"bad-ts",children);}catch(ArgumentException){rejected=true;}check(rejected,"TS bundle rejects missing, duplicate, encrypted and private-address children");}
        bool unquotedRejected=false;try{relay.Register(tsMaster.Replace("URI=\"audio\"","URI=audio"),tsRoot,"unquoted",tsChildren);}catch(ArgumentException){unquotedRejected=true;}
        check(unquotedRejected,"TS master rejects unquoted audio URI instead of leaking upstream address");
        var next=relay.Register(Manifest,Base,"replacement");check(await relay.TryReadAsync(registration.Path,CancellationToken.None)==null,"Vidy replacement releases old bundle");
        now=now.AddHours(1);check((await relay.TryReadAsync(next.Path,CancellationToken.None))!.Status==410,"Vidy relay expires absolutely");
        // A seek can overlap new fragments with downloads that have not finished yet.
        var overlapHandler=new Handler();using(var overlap=new VidyHlsRelay(handler:overlapHandler))
        {
            var overlapItem=overlap.Register(Manifest,Base,"overlap");
            string overlapText=Encoding.UTF8.GetString((await overlap.TryReadAsync(overlapItem.Path,CancellationToken.None))!.Body);
            string resource=overlapText.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
            var release=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            int active=0,maximum=0;
            overlapHandler.Reply=async(_,cancel)=>
            {
                int count=Interlocked.Increment(ref active);
                int previous;do{previous=maximum;}while(count>previous&&Interlocked.CompareExchange(ref maximum,count,previous)!=previous);
                try{await release.Task.WaitAsync(cancel);return new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[]{1,2,3})};}
                finally{Interlocked.Decrement(ref active);}
            };
            var first=overlap.TryReadAsync(resource,CancellationToken.None);
            var second=overlap.TryReadAsync(resource,CancellationToken.None);
            var third=overlap.TryReadAsync(resource,CancellationToken.None);
            check(!third.IsCompleted,"Vidy overlapping fragment waits for capacity");
            using var cancelled=new CancellationTokenSource();
            var abandoned=overlap.TryReadAsync(resource,cancelled.Token);cancelled.Cancel();
            check((await abandoned.WaitAsync(TimeSpan.FromSeconds(3)))!.Status==504,"Vidy queued fragment respects caller cancellation");
            release.SetResult(true);
            var completed=await Task.WhenAll(first,second,third).WaitAsync(TimeSpan.FromSeconds(3));
            check(completed.All(r=>r!.Status==200&&r.Body.SequenceEqual(new byte[]{1,2,3})),"Vidy overlapping fragments all complete successfully");
            check(maximum==2,"Vidy queued downloads preserve upstream concurrency bound");
            check((await overlap.TryReadAsync(resource,CancellationToken.None))!.Status==200,"Vidy cancellation does not leak download slots");
        }
        var directory=Path.Combine(Path.GetTempPath(),"vidy-relay-"+Guid.NewGuid());Directory.CreateDirectory(directory);
        try
        {
            Handler fetch = null!;
            var boundServer = TestServer.Start(port => new CineSphere.Direct.RemoteServer(directory, directory, port, "127.0.0.1", vidyRelay: new VidyHlsRelay(handler: fetch = new Handler())));
            using var server = boundServer.Server;
            using var client = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{boundServer.Port}") };
            var item=server.VidyRelay.Register(Manifest,Base,"auth");
            check((await client.GetAsync(item.Path)).StatusCode==HttpStatusCode.Forbidden,"Vidy requires trusted TV authorization");
            async Task<HttpResponseMessage> Get(string path,string? origin=null)
            {var request=new HttpRequestMessage(HttpMethod.Get,path);request.Headers.Add("X-CineSphere-TV","1");if(origin!=null)request.Headers.Add("Origin",origin);return await client.SendAsync(request);}
            check((await Get(item.Path,"https://www.vidy.st")).StatusCode==HttpStatusCode.Forbidden,"Vidy provider cannot access app relay");
            var body=await (await Get(item.Path)).Content.ReadAsStringAsync();
            var resource=body.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
            check((await Get(resource)).StatusCode==HttpStatusCode.OK,"Vidy trusted app can load registered fragment");
            int active=0;var started=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            fetch.Reply=async(_,cancel)=>{if(Interlocked.Increment(ref active)==2)started.TrySetResult(true);await Task.Delay(Timeout.Infinite,cancel);return new HttpResponseMessage(HttpStatusCode.OK);};
            var pending=Enumerable.Range(0,2).Select(_=>Get(resource)).ToArray();await started.Task.WaitAsync(TimeSpan.FromSeconds(3));
            var queued=server.VidyRelay.TryReadAsync(resource,CancellationToken.None);
            check(!queued.IsCompleted,"Vidy queues overlapping playback fragments instead of returning 429");
            server.VidyRelay.Clear();check((await Task.WhenAll(pending)).All(r=>r.StatusCode==HttpStatusCode.GatewayTimeout),"Vidy release cancels in-flight fetches");
            check((await queued.WaitAsync(TimeSpan.FromSeconds(3)))!.Status==504,"Vidy release cancels queued fragments");
        }
        finally{Directory.Delete(directory,true);}
        now=now.AddHours(-1);var final=relay.Register(Manifest,Base,"final");relay.Clear();check(await relay.TryReadAsync(final.Path,CancellationToken.None)==null,"Vidy clear revokes bundle");
    }
}
