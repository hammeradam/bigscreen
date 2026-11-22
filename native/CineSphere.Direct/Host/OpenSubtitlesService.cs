using System;
using System.Collections.Generic;
using System.IO;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace CineSphere.Direct.Host;

// Only the protected loopback TV routes may call this service. No credentials
// or signed download links are returned to the WebView or diagnostics.
public sealed class OpenSubtitlesService : IDisposable
{
    private sealed record Credentials(string ApiKey, string? Token, string Origin);
    private readonly string? path;
    private readonly HttpClient client;
    private readonly SemaphoreSlim gate = new(1);
    private readonly HashSet<int> files = new();
    private Credentials? credentials;
    private const string ApiOrigin = "https://api.opensubtitles.com";
    public OpenSubtitlesService(string? directory, HttpMessageHandler? handler = null)
    {
        path = directory == null ? null : Path.Combine(directory, "opensubtitles.json");
        client = new HttpClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(15) };
        try {
            if (path != null && File.Exists(path)) {
                var saved = JsonSerializer.Deserialize<Credentials>(File.ReadAllText(path));
                if (saved != null && ValidKey(saved.ApiKey) && ValidApiOrigin(saved.Origin)) credentials = saved;
            }
        } catch { }
    }
    private static bool ValidKey(string key) => Regex.IsMatch(key, "^[A-Za-z0-9_-]{1,256}$");
    private static bool ValidApiOrigin(string origin) => origin == ApiOrigin || origin == "https://vip-api.opensubtitles.com";
    private static string Text(JsonElement body, string key) => body.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
    private static int Number(JsonElement body, string key) => body.TryGetProperty(key, out var v) && v.TryGetInt32(out int n) ? n : 0;
    public async Task<object> Route(string operation, JsonElement body)
    {
        await gate.WaitAsync().ConfigureAwait(false);
        try {
            if (operation == "status") return new { configured = credentials != null, authenticated = credentials?.Token != null };
            if (operation == "disconnect") {
                if (path != null && File.Exists(path)) File.Delete(path);
                credentials = null; files.Clear(); return new { configured = false };
            }
            if (operation == "configure") {
                if (path == null) throw new InvalidOperationException("Private subtitle storage unavailable.");
                string key = Text(body,"apiKey").Trim(), username = Text(body,"username"), password = Text(body,"password");
                if (!ValidKey(key)) throw new InvalidOperationException("Enter a valid OpenSubtitles API key.");
                var next = new Credentials(key, null, ApiOrigin);
                if (username.Length > 0 || password.Length > 0) {
                    if (username.Length == 0 || password.Length == 0 || username.Length > 256 || password.Length > 256) throw new InvalidOperationException("Enter both OpenSubtitles username and password.");
                    var login = await Api(next,"/login",new { username, password }).ConfigureAwait(false);
                    string token = Text(login,"token"), host = Text(login,"base_url");
                    string origin = host.Length == 0 ? ApiOrigin : host.StartsWith("https://",StringComparison.Ordinal) ? host.TrimEnd('/') : "https://" + host.TrimEnd('/');
                    if (token.Length == 0 || token.Length > 8192 || !ValidApiOrigin(origin)) throw new InvalidOperationException("OpenSubtitles returned an unsupported login response.");
                    next = new Credentials(key,token,origin);
                }
                File.WriteAllText(path + ".tmp",JsonSerializer.Serialize(next)); File.Move(path + ".tmp",path,true);
                credentials = next; files.Clear(); return new { configured = true };
            }
            var saved = credentials ?? throw new InvalidOperationException("OpenSubtitles setup required. Add your API key to search.");
            if (operation == "search") {
                files.Clear();
                int id = Number(body,"id"); string type=Text(body,"type"), language=Text(body,"language");
                if (id <= 0 || (type != "movie" && type != "tv") || !Regex.IsMatch(language,"^[a-z]{2,3}(-[a-z]{2})?$")) throw new InvalidOperationException("Choose a subtitle language and a valid title.");
                // OpenSubtitles redirects noncanonical searches with HTTP 301.
                // Build the canonical URL up front; never forward credentials to
                // arbitrary redirect targets or relax the client's redirect policy.
                var query = new SortedDictionary<string,string>(StringComparer.Ordinal) {
                    ["languages"] = language,
                    ["order_by"] = "download_count",
                    ["order_direction"] = "desc",
                    ["type"] = type == "movie" ? "movie" : "episode",
                    [type == "movie" ? "tmdb_id" : "parent_tmdb_id"] = id.ToString(CultureInfo.InvariantCulture)
                };
                if (type == "tv") {
                    int season=Number(body,"season"), episode=Number(body,"episode");
                    if(season<0 || episode<=0 || !body.TryGetProperty("season",out _)) throw new InvalidOperationException("Choose an episode before finding subtitles.");
                    query["season_number"] = season.ToString(CultureInfo.InvariantCulture);
                    query["episode_number"] = episode.ToString(CultureInfo.InvariantCulture);
                }
                string canonical = string.Join("&",query.Select(pair => Uri.EscapeDataString(pair.Key)+"="+Uri.EscapeDataString(pair.Value)));
                var response=await Api(saved,"/subtitles?"+canonical).ConfigureAwait(false);
                var results = new List<object>();
                foreach(var item in response.GetProperty("data").EnumerateArray()) {
                    var attr=item.GetProperty("attributes");
                    foreach(var file in attr.GetProperty("files").EnumerateArray()) {
                        int fileId=Number(file,"file_id"); if(fileId<=0 || results.Count>=40 || !files.Add(fileId)) continue;
                        string label=Text(attr,"release"); if(label.Length==0) label=Text(file,"file_name");
                        results.Add(new {fileId,language,label=label.Length>200?label.Substring(0,200):label});
                    }
                }
                return new { results };
            }
            if(operation == "download") {
                int id=Number(body,"fileId");
                if(!files.Contains(id)) throw new InvalidOperationException("Search again before downloading that subtitle.");
                var download=await Api(saved,"/download",new {file_id=id,sub_format="webvtt"}).ConfigureAwait(false);
                if(!Uri.TryCreate(Text(download,"link"),UriKind.Absolute,out var uri) || uri.Scheme!="https" || !uri.IsDefaultPort || uri.UserInfo!="" || !(uri.Host=="opensubtitles.com" || uri.Host.EndsWith(".opensubtitles.com",StringComparison.OrdinalIgnoreCase))) throw new InvalidOperationException("OpenSubtitles returned an unsupported download address.");
                using var request=new HttpRequestMessage(HttpMethod.Get,uri);
                // Signed download links must never receive API credentials.
                var text=await Send(request).ConfigureAwait(false);
                return new {text=ToVtt(text)};
            }
            throw new InvalidOperationException("Unknown subtitle operation.");
        }
        catch(InvalidOperationException ex) { return new {error=ex.Message}; }
        catch(OperationCanceledException) { return new {error="OpenSubtitles timed out. Try again."}; }
        catch { return new {error="OpenSubtitles is unavailable. Try again."}; }
        finally { gate.Release(); }
    }
    private async Task<JsonElement> Api(Credentials saved,string route,object? body=null)
    {
        using var request=new HttpRequestMessage(body==null?HttpMethod.Get:HttpMethod.Post,saved.Origin+"/api/v1"+route);
        request.Headers.Add("Api-Key",saved.ApiKey);
        request.Headers.TryAddWithoutValidation("User-Agent","CineSphere v0.1.0");
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        if(saved.Token!=null) request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",saved.Token);
        if(body!=null) request.Content=new StringContent(JsonSerializer.Serialize(body),Encoding.UTF8,"application/json");
        using var document=JsonDocument.Parse(await Send(request).ConfigureAwait(false)); return document.RootElement.Clone();
    }
    private async Task<string> Send(HttpRequestMessage request)
    {
        using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(15));
        using var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,timeout.Token).ConfigureAwait(false);
        if((int)response.StatusCode==429 || (int)response.StatusCode==406) throw new InvalidOperationException("OpenSubtitles download or request limit reached. Try again after your quota resets.");
        if(response.StatusCode==HttpStatusCode.Unauthorized || response.StatusCode==HttpStatusCode.Forbidden) throw new InvalidOperationException("OpenSubtitles refused access. Check your API key or reconnect your account in setup.");
        if(!response.IsSuccessStatusCode) throw new InvalidOperationException("OpenSubtitles is unavailable. Try again.");
        const int limit=2_000_000;
        if(response.Content.Headers.ContentLength>limit) throw new InvalidOperationException("Subtitle response is too large.");
        using var stream=await response.Content.ReadAsStreamAsync().ConfigureAwait(false); using var bytes=new MemoryStream(); var buffer=new byte[4096]; int count;
        while((count=await stream.ReadAsync(buffer.AsMemory(),timeout.Token).ConfigureAwait(false))>0) {
            if(bytes.Length+count>limit) throw new InvalidOperationException("Subtitle response is too large.");
            bytes.Write(buffer,0,count);
        }
        return Encoding.UTF8.GetString(bytes.ToArray());
    }
    public static string ToVtt(string input)
    {
        string text=input.TrimStart('\uFEFF').Replace("\r\n","\n").Replace("\r","\n");
        var output=new StringBuilder("WEBVTT\n\n"); int cues=0;
        foreach(string block in Regex.Split(text,"\n[ \t]*\n")) {
            string[] lines=block.Split('\n'); int timing=Array.FindIndex(lines,line=>Regex.IsMatch(line,@"^(?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3} --> (?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3}"));
            if(timing<0) continue;
            string timestamps=Regex.Match(lines[timing],@"^(?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3} --> (?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3}").Value;
            timestamps=Regex.Replace(timestamps,@"(^| --> )(\d{2}:\d{2}[.,]\d{3})(?= --> |$)","${1}00:${2}");
            output.AppendLine(timestamps.Replace(',', '.'));
            for(int i=timing+1;i<lines.Length;i++) {
                string plain=WebUtility.HtmlDecode(StripTags(lines[i]));
                output.AppendLine(plain.Replace("&","&amp;").Replace("<","&lt;").Replace(">","&gt;"));
            }
            output.AppendLine(); cues++;
        }
        if(cues==0) throw new InvalidOperationException("That subtitle format could not be loaded. Choose another result.");
        return output.ToString();
    }
    private static string StripTags(string text)
    {
        // Scan once: a tag regex can take quadratic time on repeated '<'.
        var plain=new StringBuilder(); int tagStart=-1;
        for(int i=0;i<text.Length;i++) {
            if(tagStart<0) { if(text[i]=='<') tagStart=i; else plain.Append(text[i]); }
            else if(text[i]=='>') tagStart=-1;
        }
        if(tagStart>=0) plain.Append(text.Substring(tagStart));
        return plain.ToString();
    }
    public void Dispose() { client.Dispose(); }
}
