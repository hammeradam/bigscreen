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
        var registration=relay.Register(Manifest,Base,"launch");
        var manifest=await relay.TryReadAsync(registration.Path,CancellationToken.None);
        var text=Encoding.UTF8.GetString(manifest!.Body);
        check(manifest.Status==200 && text.Contains("#EXT-X-MAP:URI=\"/tv/vidy/") && !text.Contains("goldenkite") && !text.Contains("limesail"),"Vidy rewrites map and media to opaque resources");
        var map=System.Text.RegularExpressions.Regex.Match(text,"URI=\"([^\"]+)\"").Groups[1].Value;
        var segment=text.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
        var bytes=await relay.TryReadAsync(segment,CancellationToken.None);
        check(bytes!.Status==200 && bytes.Body.SequenceEqual(new byte[]{0,0,0,12,102,116,121,112}),"Vidy relay preserves fMP4 bytes");
        check(handler.Requests.Single().Headers.Referrer?.AbsoluteUri=="https://www.vidy.st/" && !handler.Requests.Single().Headers.Contains("Cookie"),"Vidy uses proven fixed Referer without cookies");
        foreach(var bad in new[]{Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-KEY:METHOD=AES-128,URI=\"secret\""),Manifest.Replace("#EXT-X-ENDLIST", ""),Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-BYTERANGE:12@0"),Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-MEDIA:TYPE=AUDIO,URI=\"audio\""),Manifest.Replace("#EXT-X-VERSION:7","#EXT-X-UNKNOWN:URI=\"secret\""),Manifest.Replace("limesail.top","127.0.0.1"),Manifest.Replace("limesail.top","limesail.top.evil.com"),Manifest.Replace("limesail.top/vd/","limesail.top/private/"),Manifest.Replace("#EXTINF:6,","#EXTINF:86401,"),Manifest.Replace("#EXT-X-MAP:","#EXT-X-MAP:BYTERANGE=\"10@0\",")})
        {bool rejected=false;try{relay.Register(bad,Base,"launch");}catch(ArgumentException){rejected=true;}check(rejected,"Vidy rejects unsupported manifest/resource");}
        check(await relay.TryReadAsync(registration.Path+"?url=x",CancellationToken.None)==null,"Vidy query cannot select upstream");
        handler.Reply=(r,c)=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.Redirect){Headers={Location=new Uri("https://127.0.0.1/vd/private")}});
        check((await relay.TryReadAsync(map,CancellationToken.None))!.Status==502,"Vidy validates every redirect");
        handler.Reply=(r,c)=>{var response=new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[1])};response.Content.Headers.ContentLength=16777217;return Task.FromResult(response);};
        check((await relay.TryReadAsync(map,CancellationToken.None))!.Status==502,"Vidy rejects oversized resource");
        var next=relay.Register(Manifest,Base,"replacement");check(await relay.TryReadAsync(registration.Path,CancellationToken.None)==null,"Vidy replacement releases old bundle");
        now=now.AddHours(1);check((await relay.TryReadAsync(next.Path,CancellationToken.None))!.Status==410,"Vidy relay expires absolutely");
        var directory=Path.Combine(Path.GetTempPath(),"vidy-relay-"+Guid.NewGuid());Directory.CreateDirectory(directory);
        try
        {
            int port=Random.Shared.Next(20000,40000);var fetch=new Handler();using var server=new CineSphere.Direct.RemoteServer(directory,directory,port,"127.0.0.1",vidyRelay:new VidyHlsRelay(handler:fetch));
            server.Start();
            using var client=new HttpClient{BaseAddress=new Uri($"http://127.0.0.1:{port}")};
            var item=server.VidyRelay.Register(Manifest,Base,"auth");
            check((await client.GetAsync(item.Path)).StatusCode==HttpStatusCode.Forbidden,"Vidy requires trusted TV authorization");
            async Task<HttpResponseMessage> Get(string path,string? origin=null)
            {var request=new HttpRequestMessage(HttpMethod.Get,path);request.Headers.Add("X-CineSphere-TV","1");if(origin!=null)request.Headers.Add("Origin",origin);return await client.SendAsync(request);}
            check((await Get(item.Path,"https://www.vidy.st")).StatusCode==HttpStatusCode.Forbidden,"Vidy provider cannot access app relay");
            var body=await (await Get(item.Path)).Content.ReadAsStringAsync();
            var resource=body.Split('\n').First(l=>l.StartsWith("/tv/vidy/"));
            check((await Get(resource)).StatusCode==HttpStatusCode.OK,"Vidy trusted app can load registered fragment");
            int active=0;var started=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            fetch.Reply=async(_,cancel)=>{if(Interlocked.Increment(ref active)==4)started.TrySetResult(true);await Task.Delay(Timeout.Infinite,cancel);return new HttpResponseMessage(HttpStatusCode.OK);};
            var pending=Enumerable.Range(0,4).Select(_=>Get(resource)).ToArray();await started.Task.WaitAsync(TimeSpan.FromSeconds(3));
            check((await Get(resource)).StatusCode==HttpStatusCode.TooManyRequests,"Vidy limits concurrency to four");
            server.VidyRelay.Clear();check((await Task.WhenAll(pending)).All(r=>r.StatusCode==HttpStatusCode.GatewayTimeout),"Vidy release cancels in-flight fetches");
        }
        finally{Directory.Delete(directory,true);}
        now=now.AddHours(-1);var final=relay.Register(Manifest,Base,"final");relay.Clear();check(await relay.TryReadAsync(final.Path,CancellationToken.None)==null,"Vidy clear revokes bundle");
    }
}
