using System.Net;
using System.Text;
using System.Text.Json;
using CineSphere.Direct.Host;

static class OpenSubtitlesCases
{
    private sealed class Handler : HttpMessageHandler
    {
        public List<string> Addresses = new();
        public string DownloadHost = "https://www.opensubtitles.com/download/example";
        public HttpStatusCode Status = HttpStatusCode.OK;
        public bool Oversized;
        public string? RequestedFormat;
        public bool CanonicalQueriesOnly;
        public List<bool> DownloadHasCredentials = new();
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Addresses.Add(request.RequestUri!.ToString());
            if(CanonicalQueriesOnly && request.RequestUri.AbsolutePath == "/api/v1/subtitles") {
                string query=request.RequestUri.Query.TrimStart('?');
                string canonical=string.Join("&",query.Split('&').OrderBy(part=>part,StringComparer.Ordinal));
                if(query!=canonical) {
                    var redirect=new HttpResponseMessage(HttpStatusCode.MovedPermanently);
                    redirect.Headers.Location=new Uri("/api/v1/subtitles?"+canonical,UriKind.Relative);
                    return redirect;
                }
            }
            if(request.RequestUri.AbsolutePath=="/api/v1/download") {
                using var downloadRequest=JsonDocument.Parse(await request.Content!.ReadAsStringAsync());
                RequestedFormat=downloadRequest.RootElement.GetProperty("sub_format").GetString();
            }
            if(request.RequestUri.AbsolutePath.StartsWith("/download/")) DownloadHasCredentials.Add(request.Headers.Contains("Api-Key") || request.Headers.Authorization != null);
            string body = request.RequestUri.AbsolutePath switch {
                "/api/v1/login" => "{\"token\":\"private-token\",\"base_url\":\"api.opensubtitles.com\"}",
                "/api/v1/subtitles" => "{\"data\":[{\"attributes\":{\"language\":\"en\",\"release\":\"Movie WEB\",\"files\":[{\"file_id\":42,\"file_name\":\"movie.srt\"}]}}]}",
                "/api/v1/download" => JsonSerializer.Serialize(new { link = DownloadHost }),
                _ => "1\n00:00:01,000 --> 00:00:02,000\n<b>Hello</b>\n\n"
            };
            return new HttpResponseMessage(Status) { Content = new StringContent(Oversized ? new string('x',2_000_001) : body, Encoding.UTF8) };
        }
    }
    public static async Task Run(Action<bool,string> check)
    {
        var directory = Path.Combine(Path.GetTempPath(), "opensubs-" + Guid.NewGuid()); Directory.CreateDirectory(directory);
        JsonElement Body(object value) => JsonSerializer.SerializeToElement(value);
        try {
            var canonicalHandler = new Handler { CanonicalQueriesOnly=true };
            using(var service=new OpenSubtitlesService(directory,canonicalHandler)) {
                await service.Route("configure",Body(new {apiKey="private-key"}));
                var movie=JsonSerializer.SerializeToElement(await service.Route("search",Body(new {type="movie",id=693134,language="en"})));
                check(movie.TryGetProperty("results",out var movieResults) && movieResults.GetArrayLength()==1,"OpenSubtitles movie search uses provider canonical query instead of failing on HTTP 301");
                var episode=JsonSerializer.SerializeToElement(await service.Route("search",Body(new {type="tv",id=10,season=2,episode=3,language="hu"})));
                check(episode.TryGetProperty("results",out var episodeResults) && episodeResults.GetArrayLength()==1,"OpenSubtitles episode search uses provider canonical query instead of failing on HTTP 301");
                check(canonicalHandler.Addresses[0].EndsWith("?languages=en&order_by=download_count&order_direction=desc&tmdb_id=693134&type=movie"),"OpenSubtitles movie query matches observed provider canonical URL");
                check(canonicalHandler.Addresses[1].EndsWith("?episode_number=3&languages=hu&order_by=download_count&order_direction=desc&parent_tmdb_id=10&season_number=2&type=episode"),"OpenSubtitles episode query keeps season and episode in canonical order");
                await service.Route("disconnect",default);
            }
            var handler = new Handler();
            using (var service = new OpenSubtitlesService(directory, handler)) {
                var missing = JsonSerializer.Serialize(await service.Route("search", Body(new { type="movie", id=1, language="en" })));
                check(missing.Contains("setup"), "OpenSubtitles missing credentials explains setup");
                await service.Route("configure", Body(new { apiKey="private-key" }));
                var results = JsonSerializer.SerializeToElement(await service.Route("search", Body(new { type="tv", id=10, season=2, episode=3, language="hu" })));
                check(results.GetProperty("results")[0].GetProperty("fileId").GetInt32()==42, "OpenSubtitles maps file results");
                check(handler.Addresses[0].Contains("parent_tmdb_id=10") && handler.Addresses[0].Contains("season_number=2") && handler.Addresses[0].Contains("episode_number=3"), "OpenSubtitles searches exact episode");
                var downloaded = JsonSerializer.SerializeToElement(await service.Route("download", Body(new { fileId=42 })));
                check(downloaded.GetProperty("text").GetString()!.StartsWith("WEBVTT\n\n") && downloaded.GetProperty("text").GetString()!.Contains("00:00:01.000 --> 00:00:02.000\nHello"), "OpenSubtitles converts SRT and renders text only");
                check(handler.RequestedFormat=="webvtt","OpenSubtitles download requests supported webvtt instead of invalid vtt");
                var unknown = JsonSerializer.Serialize(await service.Route("download", Body(new {fileId=999})));
                check(unknown.Contains("error"), "OpenSubtitles downloads only searched files");
                handler.DownloadHost="http://127.0.0.1/private";
                check(JsonSerializer.Serialize(await service.Route("download", Body(new {fileId=42}))).Contains("error"), "OpenSubtitles rejects unsafe download URLs");
                handler.DownloadHost="https://www.opensubtitles.com/download/example";
                handler.Oversized=true;
                check(JsonSerializer.Serialize(await service.Route("download",Body(new {fileId=42}))).Contains("too large"),"OpenSubtitles rejects oversized responses");
                handler.Oversized=false;
                check(handler.DownloadHasCredentials.All(value=>!value),"OpenSubtitles signed downloads never receive credentials");
                handler.Status=HttpStatusCode.TooManyRequests;
                check(JsonSerializer.Serialize(await service.Route("search", Body(new {type="movie",id=1,language="en"}))).Contains("limit"), "OpenSubtitles explains quota exhaustion");
            }
            using(var service = new OpenSubtitlesService(directory, new Handler())) {
                string status=JsonSerializer.Serialize(await service.Route("status",default));
                check(status.Contains("true") && !status.Contains("private-key"), "OpenSubtitles restores credentials without exposing them");
                await service.Route("configure",Body(new {apiKey="private-key",username="viewer",password="private-password"}));
                string disk=File.ReadAllText(Path.Combine(directory,"opensubtitles.json"));
                check(disk.Contains("private-token") && !disk.Contains("private-password"),"OpenSubtitles saves login token without password");
                check(!JsonSerializer.Serialize(await service.Route("status",default)).Contains("private-token"),"OpenSubtitles status never exposes login token");
                await service.Route("disconnect",default);
                check(!File.Exists(Path.Combine(directory,"opensubtitles.json")), "OpenSubtitles disconnect removes credentials");
            }
            check(OpenSubtitlesService.ToVtt("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n"+new string('<',200_000)).Contains("&lt;&lt;"),"OpenSubtitles processes adversarial cue text in one scan");
            check(OpenSubtitlesService.ToVtt("WEBVTT\n\n00:01.000 --> 00:02.000\nShort timestamps\n").Contains("00:00:01.000 --> 00:00:02.000"),"OpenSubtitles accepts WebVTT minute-second timestamps");
            check(OpenSubtitlesService.ToVtt("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<script>bad</script> &amp; safe\n").Contains("bad &amp; safe"),"OpenSubtitles sanitizes WebVTT cue markup");
        } finally { Directory.Delete(directory,true); }
    }
}
