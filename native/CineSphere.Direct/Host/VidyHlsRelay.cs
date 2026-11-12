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
public sealed record VidyHlsResponse(int Status,string ContentType,byte[] Body);
// Session resources are registered from observed playlists; callers cannot supply URLs.
public sealed class VidyHlsRelay : IDisposable
{
    private const int Limit=16*1024*1024;
    private readonly object gate=new();
    private readonly HttpClient client;
    private readonly Func<DateTimeOffset> clock;
    private readonly SemaphoreSlim slots=new(4);
    private Entry? entry;
    private bool disposed;
    private sealed record Entry(string Prefix,byte[] Manifest,Uri[] Resources,DateTimeOffset Expires,CancellationTokenSource Cancel);
    public VidyHlsRelay(Func<DateTimeOffset>? clock=null,HttpMessageHandler? handler=null)
    {
        this.clock=clock??(()=>DateTimeOffset.UtcNow);
        client=new HttpClient(handler??CreateHandler()){Timeout=Timeout.InfiniteTimeSpan};
    }
    private static bool Host(string name)=>name is "moon.goldenkite.top" or "limesail.top" or "olivewave.top";
    private static SocketsHttpHandler CreateHandler()=>new()
    {
        AllowAutoRedirect=false,UseCookies=false,UseProxy=false,ConnectTimeout=TimeSpan.FromSeconds(10),
        ConnectCallback=async(context,cancel)=>
        {
            if(!Host(context.DnsEndPoint.Host)||context.DnsEndPoint.Port!=443)throw new HttpRequestException();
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
        if(uri.Scheme!="https"||uri.Port!=443||!Host(uri.Host)||uri.UserInfo.Length!=0||uri.Fragment.Length!=0||!uri.AbsolutePath.StartsWith("/vd/",StringComparison.Ordinal)||uri.AbsolutePath.Contains('%')||uri.AbsolutePath.Split('/').Length<4)throw new ArgumentException("Unsupported Vidy address");
        return uri;
    }
    public VidyHlsRegistration Register(string manifest,string baseUrl,string launchId)
    {
        if(string.IsNullOrWhiteSpace(launchId)||launchId.Length>128||manifest==null||manifest.Length>1000000||manifest.Any(c=>char.IsControl(c)&&c!='\n'&&c!='\r'&&c!='\t'))throw new ArgumentException("Invalid Vidy registration");
        var basis=Safe(baseUrl);var lines=manifest.Replace("\r\n","\n").Split('\n');
        if(lines[0]!="#EXTM3U")throw new ArgumentException("Unsupported Vidy playlist");
        string prefix="/tv/vidy/"+Guid.NewGuid().ToString("N")+"/";
        var resources=new List<Uri>();var rewritten=new List<string>();bool map=false,end=false,pending=false;int segments=0;double duration=0;
        string RegisterResource(string value)
        {var address=Safe(value,basis);int index=resources.Count;resources.Add(address);return prefix+index.ToString(CultureInfo.InvariantCulture);}
        foreach(var raw in lines)
        {
            var line=raw.Trim();if(line.Length==0)continue;if(end)throw new ArgumentException("Data after Vidy ENDLIST");
            if(!line.StartsWith('#'))
            {
                if(!map||!pending||++segments>20000)throw new ArgumentException("Invalid Vidy fragment");
                rewritten.Add(RegisterResource(line));pending=false;continue;
            }
            if(line.StartsWith("#EXT-X-MAP:",StringComparison.Ordinal))
            {
                var match=Regex.Match(line,"^#EXT-X-MAP:URI=\"([^\"]+)\"$");
                if(map||pending||segments!=0||!match.Success)throw new ArgumentException("Unsupported Vidy map");
                rewritten.Add("#EXT-X-MAP:URI=\""+RegisterResource(match.Groups[1].Value)+"\"");map=true;continue;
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
        if(!map||!end||segments==0||pending)throw new ArgumentException("Incomplete Vidy VOD");
        var next=new Entry(prefix,Encoding.UTF8.GetBytes(string.Join("\n",rewritten)+"\n"),resources.ToArray(),clock().AddHours(1),new CancellationTokenSource());
        lock(gate){if(disposed)throw new ObjectDisposedException(nameof(VidyHlsRelay));entry?.Cancel.Cancel();entry=next;}
        return new VidyHlsRegistration(prefix+"manifest.m3u8");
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
        string id=path.Substring(current.Prefix.Length);
        if(!Regex.IsMatch(id,@"^(0|[1-9][0-9]{0,4})$")||!int.TryParse(id,out int index)||index>=current.Resources.Length)return null;
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancel,current.Cancel.Token);
        timeout.CancelAfter(remaining<TimeSpan.FromSeconds(30)?remaining:TimeSpan.FromSeconds(30));
        bool acquired=false;
        try
        {
            acquired=await slots.WaitAsync(0,timeout.Token).ConfigureAwait(false);if(!acquired)return new(429,"application/octet-stream",Array.Empty<byte>());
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
                return new(200,"video/mp4",output.ToArray());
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
