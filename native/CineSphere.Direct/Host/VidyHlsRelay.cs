using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
namespace CineSphere.Direct.Host;
public sealed record VidyHlsRegistration(string Path);
public sealed record VidyHlsPlaylist(string Base,string Manifest);
public sealed record VidyHlsResponse(int Status,string ContentType,byte[] Body);
// Session resources are registered from observed playlists; callers cannot supply URLs.
public sealed class VidyHlsRelay : IDisposable
{
    // Tulsa 4K fragments exceed 16 MiB. Two fetches keep the aggregate byte
    // budget at 64 MiB while accepting fragments up to 32 MiB.
    private const int Limit=32*1024*1024;
    private readonly object gate=new();
    private readonly HttpClient client;
    private readonly Func<DateTimeOffset> clock;
    private readonly SemaphoreSlim slots=new(2);
    private Entry? entry;
    private bool disposed;
    private sealed record Entry(string Prefix,byte[] Manifest,Uri[] Resources,DateTimeOffset Expires,CancellationTokenSource Cancel,Dictionary<string,byte[]> Playlists);
    public VidyHlsRelay(Func<DateTimeOffset>? clock=null,HttpMessageHandler? handler=null)
    {
        this.clock=clock??(()=>DateTimeOffset.UtcNow);
        client=new HttpClient(handler??CreateHandler()){Timeout=Timeout.InfiniteTimeSpan};
    }
    private static SocketsHttpHandler CreateHandler()=>new()
    {
        AllowAutoRedirect=false,UseCookies=false,UseProxy=false,ConnectTimeout=TimeSpan.FromSeconds(10),
        ConnectCallback=async(context,cancel)=>
        {
            if(context.DnsEndPoint.Port!=443)throw new HttpRequestException();
            var address=DashRelay.SelectAddress(await Dns.GetHostAddressesAsync(context.DnsEndPoint.Host).WaitAsync(cancel).ConfigureAwait(false));
            var socket=new Socket(address.AddressFamily,SocketType.Stream,ProtocolType.Tcp);
            try{await socket.ConnectAsync(new IPEndPoint(address,443),cancel).ConfigureAwait(false);return new NetworkStream(socket,true);}
            catch{socket.Dispose();throw;}
        }
    };
    private static Uri Safe(string value,Uri? basis=null)
    {
        if(value.Length>4096||value.Contains('\\')||value.Any(char.IsControl))throw new ArgumentException("Unsupported Vidy address");
        Uri uri;
        try{uri=basis==null?new Uri(value,UriKind.Absolute):new Uri(basis,value);}catch{throw new ArgumentException("Unsupported Vidy address");}
        if(uri.Scheme!="https"||uri.Port!=443||uri.UserInfo.Length!=0||uri.Fragment.Length!=0||!(uri.AbsolutePath.StartsWith("/vd/",StringComparison.Ordinal)||uri.AbsolutePath.StartsWith("/fine/",StringComparison.Ordinal))||uri.AbsolutePath.Contains('%')||uri.AbsolutePath.Split('/').Length<3)throw new ArgumentException("Unsupported Vidy address");
        // Reject literal local addresses at registration as well as at connect.
        // DNS names are resolved once per connection and pinned to a public IP.
        if(IPAddress.TryParse(uri.DnsSafeHost,out var literal))
        {try{DashRelay.SelectAddress(new[]{literal});}catch(HttpRequestException){throw new ArgumentException("Unsupported Vidy address");}}
        return uri;
    }
    public VidyHlsRegistration Register(string manifest,string baseUrl,string launchId,VidyHlsPlaylist[]? playlists=null)
    {
        if(string.IsNullOrWhiteSpace(launchId)||launchId.Length>128||manifest==null||manifest.Length>1000000||manifest.Any(c=>char.IsControl(c)&&c!='\n'&&c!='\r'&&c!='\t'))throw new ArgumentException("Invalid Vidy registration");
        var basis=Safe(baseUrl);
        string prefix="/tv/vidy/"+Guid.NewGuid().ToString("N")+"/";
        var resources=new List<Uri>();var localPlaylists=new Dictionary<string,byte[]>();
        string RegisterResource(string value,Uri parent)
        {var address=Safe(value,parent);int index=resources.Count;resources.Add(address);return prefix+index.ToString(CultureInfo.InvariantCulture);}
        string RewriteMedia(string text,Uri parent,bool ts)
        {
            if(text.Length>1000000||text.Any(c=>char.IsControl(c)&&c!='\n'&&c!='\r'&&c!='\t'))throw new ArgumentException("Invalid Vidy media playlist");
            var lines=text.Replace("\r\n","\n").Split('\n');
            if(lines[0]!="#EXTM3U")throw new ArgumentException("Unsupported Vidy playlist");
            var rewritten=new List<string>();bool map=false,end=false,pending=false;int segments=0;double duration=0;
            foreach(var raw in lines)
            {
                var line=raw.Trim();if(line.Length==0)continue;if(end)throw new ArgumentException("Data after Vidy ENDLIST");
                if(!line.StartsWith('#'))
                {
                    if((!ts&&!map)||!pending||++segments>20000||resources.Count>=20000)throw new ArgumentException("Invalid Vidy fragment");
                    rewritten.Add(RegisterResource(line,parent));pending=false;continue;
                }
                if(line.StartsWith("#EXT-X-MAP:",StringComparison.Ordinal))
                {
                    var match=Regex.Match(line,"^#EXT-X-MAP:URI=\"([^\"]+)\"$");
                    if(ts||map||pending||segments!=0||!match.Success)throw new ArgumentException("Unsupported Vidy map");
                    rewritten.Add("#EXT-X-MAP:URI=\""+RegisterResource(match.Groups[1].Value,parent)+"\"");map=true;continue;
                }
                if(line.StartsWith("#EXTINF:",StringComparison.Ordinal))
                {
                    var match=Regex.Match(line,@"^#EXTINF:([0-9]+(?:\.[0-9]+)?),[^\r\n]*$");
                    if(pending||!match.Success||!double.TryParse(match.Groups[1].Value,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out var seconds)||!double.IsFinite(seconds)||seconds<=0||(duration+=seconds)>86400)throw new ArgumentException("Unbounded Vidy duration");pending=true;
                }
                else if(line=="#EXT-X-ENDLIST"){if(pending)throw new ArgumentException("Missing Vidy fragment");end=true;}
                else if(line!="#EXTM3U"&&line!="#EXT-X-INDEPENDENT-SEGMENTS"&&line!="#EXT-X-PLAYLIST-TYPE:VOD"&&line!="#EXT-X-ALLOW-CACHE:YES"&&line!="#EXT-X-ALLOW-CACHE:NO"&&!Regex.IsMatch(line,@"^#EXT-X-(VERSION|TARGETDURATION|MEDIA-SEQUENCE):[0-9]{1,10}$"))throw new ArgumentException("Unsupported Vidy directive");
                rewritten.Add(line);
            }
            if((!ts&&!map)||!end||segments==0||pending)throw new ArgumentException("Incomplete Vidy VOD");
            return string.Join("\n",rewritten)+"\n";
        }
        string result;
        if(playlists==null) result=RewriteMedia(manifest,basis,false);
        else
        {
            if(playlists.Length!=2||playlists.Any(p=>p==null||p.Manifest==null||p.Base==null)||playlists.Sum(p=>p.Manifest.Length)>1000000)throw new ArgumentException("Invalid Vidy master bundle");
            var children=playlists.ToDictionary(p=>Safe(p.Base).AbsoluteUri,p=>p.Manifest);
            var lines=manifest.Replace("\r\n","\n").Split('\n').Where(l=>l.Length>0).ToArray();
            if(lines.Length!=5||lines[0]!="#EXTM3U"||lines[1]!="#EXT-X-VERSION:3"||!lines[2].StartsWith("#EXT-X-MEDIA:TYPE=AUDIO,",StringComparison.Ordinal)||!lines[3].StartsWith("#EXT-X-STREAM-INF:",StringComparison.Ordinal))throw new ArgumentException("Unsupported Vidy master");
            var audio=Attributes(lines[2],new[]{"TYPE","GROUP-ID","NAME","DEFAULT","AUTOSELECT","LANGUAGE","URI"});
            var video=Attributes(lines[3],new[]{"PROGRAM-ID","BANDWIDTH","CODECS","RESOLUTION","AUDIO","FRAME-RATE","VIDEO-RANGE"});
            if(!audio.TryGetValue("GROUP-ID",out var group)||!audio.TryGetValue("URI",out var audioUri)||!video.TryGetValue("AUDIO",out var videoGroup)||group!=videoGroup||!video.TryGetValue("BANDWIDTH",out var bandwidth)||!int.TryParse(bandwidth,out int rate)||rate<=0)throw new ArgumentException("Invalid Vidy audio group");
            string Child(string address,string name)
            {
                var uri=Safe(address,basis);if(!children.TryGetValue(uri.AbsoluteUri,out var text))throw new ArgumentException("Missing Vidy child playlist");
                string path=prefix+name+".m3u8";localPlaylists.Add(path,Encoding.UTF8.GetBytes(RewriteMedia(text,uri,true)));return path;
            }
            string sound=Child(audioUri,"audio"),picture=Child(lines[4],"video");
            result=string.Join("\n",new[]{lines[0],lines[1],Regex.Replace(lines[2],"URI=\"[^\"]+\"","URI=\""+sound+"\""),lines[3],picture})+"\n";
        }
        var next=new Entry(prefix,Encoding.UTF8.GetBytes(result),resources.ToArray(),clock().AddHours(1),new CancellationTokenSource(),localPlaylists);
        lock(gate){if(disposed)throw new ObjectDisposedException(nameof(VidyHlsRelay));entry?.Cancel.Cancel();entry=next;}
        return new VidyHlsRegistration(prefix+"manifest.m3u8");
    }
    private static Dictionary<string,string> Attributes(string line,string[] allowed)
    {
        string text=line.Substring(line.IndexOf(':')+1);var result=new Dictionary<string,string>();int offset=0;
        foreach(Match match in Regex.Matches(text,"(?:^|,)([A-Z0-9-]+)=(?:\"([^\"]*)\"|([^,\"\\s]+))"))
        {
            if(match.Groups[1].Value=="URI"&&!match.Groups[2].Success)throw new ArgumentException("Vidy URI must be quoted");
            if(match.Index!=offset||!allowed.Contains(match.Groups[1].Value)||!result.TryAdd(match.Groups[1].Value,match.Groups[2].Success?match.Groups[2].Value:match.Groups[3].Value))throw new ArgumentException("Unsupported Vidy attributes");
            offset+=match.Length;
        }
        if(offset!=text.Length)throw new ArgumentException("Unsupported Vidy attributes");return result;
    }
    public void Clear(){lock(gate){entry?.Cancel.Cancel();entry=null;}}
    public void Dispose(){lock(gate){if(disposed)return;disposed=true;Clear();}client.Dispose();}
    public async Task<VidyHlsResponse?> TryReadAsync(string path,CancellationToken cancel)
    {
        Entry? current;lock(gate)current=entry;
        if(current==null||!path.StartsWith(current.Prefix,StringComparison.Ordinal)||path.Contains('?')||path.Contains('#'))return null;
        var remaining=current.Expires-clock();
        if(remaining<=TimeSpan.Zero){current.Cancel.Cancel();return new(410,"application/octet-stream",Array.Empty<byte>());}
        if(path==current.Prefix+"manifest.m3u8")return new(200,"application/vnd.apple.mpegurl",current.Manifest);
        if(current.Playlists.TryGetValue(path,out var child))return new(200,"application/vnd.apple.mpegurl",child);
        string id=path.Substring(current.Prefix.Length);
        if(!Regex.IsMatch(id,@"^(0|[1-9][0-9]{0,4})$")||!int.TryParse(id,out int index)||index>=current.Resources.Length)return null;
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancel,current.Cancel.Token);
        timeout.CancelAfter(remaining<TimeSpan.FromSeconds(30)?remaining:TimeSpan.FromSeconds(30));
        bool acquired=false;
        try
        {
            // Seeking and separate audio/video can overlap fragment downloads.
            // Wait within the request deadline instead of rejecting normal bursts.
            await slots.WaitAsync(timeout.Token).ConfigureAwait(false);acquired=true;
            var address=current.Resources[index];
            for(int redirect=0;redirect<=3;redirect++)
            {
                using var request=new HttpRequestMessage(HttpMethod.Get,address);request.Headers.Referrer=new Uri("https://www.vidy.st/");
                using var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,timeout.Token).ConfigureAwait(false);
                if((int)response.StatusCode is 301 or 302 or 303 or 307 or 308)
                {if(redirect==3||response.Headers.Location==null)throw new IOException();address=Safe(response.Headers.Location.ToString(),address);continue;}
                if(response.StatusCode!=HttpStatusCode.OK||response.Content.Headers.ContentLength>Limit)throw new IOException();
                using var input=await response.Content.ReadAsStreamAsync(timeout.Token).ConfigureAwait(false);using var output=new MemoryStream();var buffer=new byte[32768];int read;
                while((read=await input.ReadAsync(buffer.AsMemory(),timeout.Token).ConfigureAwait(false))>0){if(output.Length+read>Limit)throw new IOException();output.Write(buffer,0,read);}
                timeout.Token.ThrowIfCancellationRequested();
                lock(gate){if(entry!=current)throw new OperationCanceledException();}
                return new(200,current.Playlists.Count>0?"video/mp2t":"video/mp4",output.ToArray());
            }
            throw new IOException();
        }
        catch(OperationCanceledException){return new(504,"application/octet-stream",Array.Empty<byte>());}
        catch{return new(502,"application/octet-stream",Array.Empty<byte>());}
        finally{if(acquired)slots.Release();}
    }
    public async Task Handle(HttpListenerContext context,CancellationToken cancel)
    {
        var response=context.Response;
        try
        {
            var request=context.Request;var result=request.HttpMethod is not ("GET" or "HEAD")?new VidyHlsResponse(405,"application/octet-stream",Array.Empty<byte>()):request.Headers["Range"]!=null?new VidyHlsResponse(416,"application/octet-stream",Array.Empty<byte>()):await TryReadAsync(request.RawUrl??"",cancel).ConfigureAwait(false);
            result??=new(404,"application/octet-stream",Array.Empty<byte>());
            response.StatusCode=result.Status;response.ContentType=result.ContentType;response.Headers["Cache-Control"]="no-store";response.Headers["X-Content-Type-Options"]="nosniff";response.Headers["Referrer-Policy"]="no-referrer";response.ContentLength64=result.Body.Length;
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancel);timeout.CancelAfter(TimeSpan.FromSeconds(15));
            if(request.HttpMethod!="HEAD")await response.OutputStream.WriteAsync(result.Body.AsMemory(),timeout.Token).ConfigureAwait(false);response.Close();
        }
        catch{response.Abort();}
    }
}
