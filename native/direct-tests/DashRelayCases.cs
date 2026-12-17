using System.Net;
using System.Text.RegularExpressions;
using CineSphere.Direct;
using CineSphere.Direct.Host;

static class DashRelayCases
{
    const string Base = "https://surge.flooderrr.store/sacdn/dash/title/manifest.mpd";
    const string Xml = "<MPD xmlns='urn:mpeg:dash:schema:mpd:2011' type='static' mediaPresentationDuration='PT12S'><Period><AdaptationSet codecs='hev1.1.6.L90.90' contentType='video'><SegmentTemplate timescale='1' startNumber='1' initialization='init-$RepresentationID$.m4s' media='seg-$Number%05d$.m4s'><SegmentTimeline><S d='4' r='2'/></SegmentTimeline></SegmentTemplate><Representation id='a' bandwidth='128000'/></AdaptationSet></Period></MPD>";
    sealed class Fetch : HttpMessageHandler
    {
        public Func<HttpRequestMessage,CancellationToken,Task<HttpResponseMessage>> Response = (_,_) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[]{1,2,3})});
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken cancel) => Response(request,cancel);
    }
    public static async Task Run(Action<bool,string> check)
    {
        check(DashRelay.SelectAddress(new[]{IPAddress.Parse("2606:4700::1"),IPAddress.Loopback,IPAddress.Parse("104.21.1.1")}).Equals(IPAddress.Parse("104.21.1.1")), "DASH pins validated public IPv4 despite AAAA and private DNS answers");
        bool privateRejected=false;
        try { DashRelay.SelectAddress(new[]{IPAddress.Loopback,IPAddress.Parse("10.0.0.1"),IPAddress.Parse("169.254.169.254"),IPAddress.IPv6Loopback,IPAddress.Parse("100.64.0.1")}); } catch(HttpRequestException) { privateRejected=true; }
        check(privateRejected,"DASH rejects DNS with no public supported address");
        var now = DateTimeOffset.UtcNow;
        using var relay = new DashRelay(() => now);
        var shaped = Xml.Replace("<MPD ","<MPD xmlns:xsi='http://www.w3.org/2001/XMLSchema-instance' xmlns:xlink='http://www.w3.org/1999/xlink' xsi:schemaLocation='urn:mpeg:DASH:schema:MPD:2011 https://schema.invalid/test.xsd' ").Replace("<Period>","<ProgramInformation><Title>fixture</Title></ProgramInformation><ServiceDescription id='0'/><Period>").Replace("<AdaptationSet ","<AdaptationSet bitstreamSwitching='true' ").Replace(".m4s'",".m4s?sc=redacted&amp;host=https%3A%2F%2Fexample.invalid'");
        check(relay.Register(shaped,Base,"shaped").Codecs.Length==1,"DASH accepts inert FFmpeg metadata and encoded signed query");
        var registration = relay.Register(Xml, Base, "launch-1");
        check(registration.Path.StartsWith("/tv/stream/") && registration.Path.EndsWith("/manifest.mpd"), "DASH registration returns opaque local path");
        check(registration.Codecs.SequenceEqual(new[]{"hev1.1.6.L90.90"}), "DASH inherits codec");
        void Reject(string xml, string source = Base)
        {
            bool rejected = false; try { relay.Register(xml, source, "launch"); } catch (ArgumentException) { rejected = true; }
            check(rejected, "DASH rejects hostile/unsupported manifest");
        }
        Reject(Xml, "https://127.0.0.1/sacdn/dash/a");
        Reject(Xml, "https://user@surge.flooderrr.store/sacdn/dash/a");
        Reject(shaped.Replace("<Period>","<Period xlink:href='https://evil.example/' >"));
        Reject(Xml.Replace("type='static'", "type='dynamic'"));
        Reject(Xml.Replace("<Period>", "<Period><ContentProtection/>"));
        Reject(Xml.Replace("<Period>", "<Period><BaseURL>https://evil.example/sacdn/dash/</BaseURL>"));
        Reject(Xml.Replace("r='2'", "r='-1'"));
        Reject(Xml.Replace("r='2'", "r='20000'"));
        Reject(Xml.Replace("$Number%05d$", "$Time$"));
        Reject(Xml.Replace("<Period>", "<Period><UTCTiming value='https://evil.example/'/>"));
        Reject("<!DOCTYPE MPD [<!ENTITY x SYSTEM 'file:///etc/passwd'>]>" + Xml);
        Reject(Xml.Replace("PT12S", "PT25H"));
        Reject(Xml.Replace("</Period>", "</Period><Period/>"));
        var directory = Path.Combine(Path.GetTempPath(), "dash-relay-" + Guid.NewGuid()); Directory.CreateDirectory(directory);
        try
        {
            Fetch fetch = null!;
            var boundServer = TestServer.Start(port => new RemoteServer(directory, directory, port, "127.0.0.1", () => now, streamRelay: new DashRelay(() => now, fetch = new Fetch())));
            using var server = boundServer.Server;
            using var client = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{boundServer.Port}") };
            var item = server.StreamRelay.Register(Xml, Base, "launch");
            check((await client.GetAsync(item.Path)).StatusCode == HttpStatusCode.Forbidden, "DASH route requires trusted TV source");
            async Task<HttpResponseMessage> Get(string path, string? origin = null)
            {
                var request = new HttpRequestMessage(HttpMethod.Get,path); request.Headers.Add("X-CineSphere-TV","1");
                if(origin != null) request.Headers.Add("Origin",origin); return await client.SendAsync(request);
            }
            check((await Get(item.Path,"https://evil.example")).StatusCode == HttpStatusCode.Forbidden,"DASH route rejects foreign origin");
            var manifest = await Get(item.Path); var body = await manifest.Content.ReadAsStringAsync();
            check(manifest.IsSuccessStatusCode && body.Contains("/tv/stream/") && !body.Contains("init-a") && !body.Contains("https://"),"DASH rewrites inherited templates without remote locations");
            check((await Get(item.Path.Replace("manifest.mpd","unknown"))).StatusCode == HttpStatusCode.NotFound,"DASH rejects unregistered resource");
            string audioSets = string.Join("", new[]{"en","hu"}.Select(lang => "<AdaptationSet contentType='audio' lang='"+lang+"' codecs='mp4a.40.2'><Role schemeIdUri='urn:mpeg:dash:role:2011' value='main'/><SegmentTemplate timescale='1' duration='4' initialization='init-$RepresentationID$.m4s' media='audio-$RepresentationID$-$Number$.m4s'/><Representation id='"+lang+"' bandwidth='32000'/></AdaptationSet>"));
            var multiAudio = server.StreamRelay.Register(Xml.Replace("</Period>",audioSets+"</Period>"),Base,"multi-audio");
            var multiBody = await (await Get(multiAudio.Path)).Content.ReadAsStringAsync();
            check(multiBody.Contains("lang=\"en\"") && multiBody.Contains("lang=\"hu\"") && Regex.Matches(multiBody,"<AdaptationSet").Count==3 && Regex.Matches(multiBody,"<Role").Count==2,"DASH relay preserves multiple audio languages and roles");
            var media = Regex.Match(body,"media=\"([^\"]+)\"").Groups[1].Value.Replace("$Number$","1");
            fetch.Response = (request,_) =>
            {
                check(request.RequestUri!.AbsoluteUri == "https://surge.flooderrr.store/sacdn/dash/title/seg-00001.m4s", "DASH expands only validated padded number");
                check(request.Headers.Referrer?.AbsoluteUri == "https://vidlink.pro/" && request.Headers.GetValues("Origin").Single()=="https://vidlink.pro", "DASH fixes provider headers");
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[]{1,2,3})});
            };
            check((await Get(media)).IsSuccessStatusCode,"DASH registered numeric media is fetched");
            check((await Get(media[..media.LastIndexOf('/')]+"/4")).StatusCode==HttpStatusCode.NotFound,"DASH rejects out of range segment before fetch");
            check((await Get(media+"?url=https://evil.example")).StatusCode==HttpStatusCode.NotFound,"DASH rejects client query");
            using(var ranged = new HttpRequestMessage(HttpMethod.Get,media))
            {
                ranged.Headers.Add("X-CineSphere-TV","1"); ranged.Headers.TryAddWithoutValidation("Range","bytes=0-");
                check((await client.SendAsync(ranged)).StatusCode==HttpStatusCode.RequestedRangeNotSatisfiable,"DASH rejects unbounded range");
            }
            fetch.Response = (_,_) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.Redirect){Headers={Location=new Uri("https://evil.example/")}});
            check((await Get(media)).StatusCode==HttpStatusCode.BadGateway,"DASH does not follow upstream redirects");
            fetch.Response = (_,_) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[8*1024*1024+1])});
            check((await Get(media)).StatusCode==HttpStatusCode.BadGateway,"DASH bounds upstream media body");
            int active=0; var started=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            fetch.Response = async (_,cancel) =>
            {
                if(Interlocked.Increment(ref active)==4) started.TrySetResult(true);
                await Task.Delay(Timeout.Infinite,cancel); return new HttpResponseMessage(HttpStatusCode.OK);
            };
            var pending=Enumerable.Range(0,4).Select(_=>Get(media)).ToArray();
            await started.Task.WaitAsync(TimeSpan.FromSeconds(3));
            check((await Get(media)).StatusCode==HttpStatusCode.TooManyRequests,"DASH caps concurrent upstream requests at four");
            server.StreamRelay.Clear();
            check((await Task.WhenAll(pending)).All(r=>r.StatusCode==HttpStatusCode.GatewayTimeout),"DASH clear cancels in-flight fetches");
            item=server.StreamRelay.Register(Xml,Base,"expiry");
            now = now.AddHours(1);
            check((await Get(item.Path)).StatusCode == HttpStatusCode.Gone,"DASH registrations expire within one hour");
            var next = server.StreamRelay.Register(Xml,Base,"next"); server.StreamRelay.Clear();
            check((await Get(next.Path)).StatusCode == HttpStatusCode.NotFound,"DASH clear invalidates old registration");
        }
        finally { Directory.Delete(directory,true); }
    }
}
