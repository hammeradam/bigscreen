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
using System.Xml;
using System.Xml.Linq;

namespace CineSphere.Direct.Host;

public sealed record DashStreamRegistration(string Path, string[] Codecs);

// Deliberately supports only the bounded static Number-based DASH profile observed
// on VidLink's media CDN. No request parameter is ever used as an upstream URL.
public sealed class DashRelay : IDisposable
{
    private const int Limit = 8 * 1024 * 1024;
    private readonly object gate = new();
    private readonly Func<DateTimeOffset> clock;
    private readonly HttpClient client;
    private readonly SemaphoreSlim slots = new(4);
    private readonly Dictionary<string, Entry> entries = new();
    private bool disposed;
    private sealed record Resource(Uri Init, string Media, long First, long Last, int Width);
    private sealed record Entry(byte[] Manifest, Dictionary<string, Resource> Resources, DateTimeOffset Expires, CancellationTokenSource Cancel);
    private static readonly Regex Number = new(@"\$Number(?:%0([1-9][0-9]?)d)?\$", RegexOptions.CultureInvariant);
    private static readonly HashSet<string> Elements = new(new[] { "MPD", "Period", "AdaptationSet", "Representation", "BaseURL", "SegmentTemplate", "SegmentTimeline", "S", "AudioChannelConfiguration", "Role", "ProgramInformation", "Title", "ServiceDescription" });

    public DashRelay(Func<DateTimeOffset>? clock = null, HttpMessageHandler? handler = null)
    {
        this.clock = clock ?? (() => DateTimeOffset.UtcNow);
        client = new HttpClient(handler ?? CreateHandler()) { Timeout = Timeout.InfiniteTimeSpan };
    }
    private static SocketsHttpHandler CreateHandler() => new()
    {
        AllowAutoRedirect = false, UseCookies = false, UseProxy = false,
        ConnectCallback = async (context, cancel) =>
        {
            if (context.DnsEndPoint.Host != "surge.flooderrr.store" || context.DnsEndPoint.Port != 443) throw new HttpRequestException();
            var addresses = await Dns.GetHostAddressesAsync(context.DnsEndPoint.Host).WaitAsync(cancel).ConfigureAwait(false);
            var address = SelectAddress(addresses);
            var socket = new Socket(address.AddressFamily, SocketType.Stream, ProtocolType.Tcp);
            try { await socket.ConnectAsync(new IPEndPoint(address,443),cancel).ConfigureAwait(false); return new NetworkStream(socket,true); }
            catch { socket.Dispose(); throw; }
        }
    };
    internal static IPAddress SelectAddress(IEnumerable<IPAddress> addresses) => addresses.FirstOrDefault(IsPublic) ?? throw new HttpRequestException();
    private static bool IsPublic(IPAddress address)
    {
        if(address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        if(address.AddressFamily != AddressFamily.InterNetwork) return false; // Fail closed on unclassified IPv6 ranges.
        var b = address.GetAddressBytes();
        return !(b[0] is 0 or 10 or 127 || b[0] >= 224 || b[0] == 169 && b[1] == 254 || b[0] == 172 && b[1] is >=16 and <=31 || b[0] == 192 && (b[1] == 168 || b[1] == 0 || b[1] == 2) || b[0] == 100 && b[1] is >=64 and <=127 || b[0] == 198 && (b[1] is 18 or 19 || b[1] == 51 && b[2] == 100) || b[0] == 203 && b[1] == 0 && b[2] == 113);
    }
    private static Uri SafeUri(string value, Uri? baseUri = null)
    {
        if(value.Length > 4096 || value.Contains('\\') || value.Any(char.IsControl)) throw new ArgumentException("Unsupported DASH resource");
        Uri uri;
        try { uri = baseUri == null ? new Uri(value,UriKind.Absolute) : new Uri(baseUri,value); } catch { throw new ArgumentException("Unsupported DASH resource"); }
        if(uri.Scheme != "https" || uri.Host != "surge.flooderrr.store" || uri.Port != 443 || uri.UserInfo.Length != 0 || uri.Fragment.Length != 0 || !uri.AbsolutePath.StartsWith("/sacdn/dash/",StringComparison.Ordinal) || uri.AbsolutePath.Contains('%')) throw new ArgumentException("Unsupported DASH resource");
        return uri;
    }
    private static long Integer(string? value, long fallback = 0) => value == null ? fallback : long.TryParse(value,NumberStyles.None,CultureInfo.InvariantCulture,out var result) ? result : throw new ArgumentException("Invalid DASH number");
    public DashStreamRegistration Register(string xml, string baseUrl, string launchId)
    {
        try { return RegisterCore(xml,baseUrl,launchId); }
        catch (Exception error) when (error is XmlException or InvalidOperationException or OverflowException or FormatException or UriFormatException) { throw new ArgumentException("Unsupported DASH manifest"); }
    }
    private DashStreamRegistration RegisterCore(string xml, string baseUrl, string launchId)
    {
        if(string.IsNullOrWhiteSpace(launchId) || launchId.Length > 128 || xml == null || xml.Length > 262144) throw new ArgumentException("Invalid DASH registration");
        var source = SafeUri(baseUrl);
        using var reader = XmlReader.Create(new StringReader(xml),new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 262144 });
        var doc = XDocument.Load(reader); var root = doc.Root ?? throw new ArgumentException("Invalid DASH document");
        XNamespace ns = "urn:mpeg:dash:schema:mpd:2011";
        if(root.Name != ns + "MPD" || root.Attribute("type")?.Value != "static" || root.Elements(ns+"Period").Count() != 1) throw new ArgumentException("Unsupported DASH profile");
        root.Attribute(XName.Get("schemaLocation","http://www.w3.org/2001/XMLSchema-instance"))?.Remove(); // Schema hints are inert; never resolve them.
        foreach(var element in root.DescendantsAndSelf())
        {
            if(element.Name.Namespace != ns || !Elements.Contains(element.Name.LocalName)) throw new ArgumentException("Unsupported DASH element");
            string allowed = element.Name.LocalName switch
            {
                "MPD" => "BaseURL Period ProgramInformation ServiceDescription", "ProgramInformation" => "Title", "Period" => "BaseURL AdaptationSet SegmentTemplate",
                "AdaptationSet" => "BaseURL SegmentTemplate Representation Role AudioChannelConfiguration",
                "Representation" => "BaseURL SegmentTemplate AudioChannelConfiguration", "SegmentTemplate" => "SegmentTimeline",
                "SegmentTimeline" => "S", _ => ""
            };
            if(element.Elements().Any(child => !allowed.Split(' ').Contains(child.Name.LocalName)) || element.Name.LocalName is not ("BaseURL" or "Title") && element.Nodes().OfType<XText>().Any(text => !string.IsNullOrWhiteSpace(text.Value))) throw new ArgumentException("Unsupported DASH structure");
            foreach(var attribute in element.Attributes().Where(a => !a.IsNamespaceDeclaration))
                if(attribute.Name.NamespaceName.Length != 0 || attribute.Name.LocalName is "href" or "sourceURL" or "index" or "indexRange" || attribute.Value.Contains("://")) throw new ArgumentException("Unsupported DASH directive");
        }
        root.Elements(ns+"ProgramInformation").Remove(); root.Elements(ns+"ServiceDescription").Remove();
        double duration = XmlConvert.ToTimeSpan(root.Attribute("mediaPresentationDuration")?.Value ?? root.Element(ns+"Period")!.Attribute("duration")?.Value ?? "").TotalSeconds;
        if(!double.IsFinite(duration) || duration <= 0 || duration > 86400) throw new ArgumentException("Unbounded DASH duration");
        var representations = root.Descendants(ns+"Representation").ToArray();
        if(representations.Length is < 1 or > 32) throw new ArgumentException("Invalid DASH representations");
        var token = Guid.NewGuid().ToString("N"); string prefix = "/tv/stream/"+token+"/";
        var resources = new Dictionary<string,Resource>(); var codecs = new HashSet<string>(); long total = 0;
        foreach(var rep in representations)
        {
            var chain = rep.AncestorsAndSelf().Reverse().ToArray(); var location = source;
            foreach(var scope in chain)
            {
                var bases = scope.Elements(ns+"BaseURL").ToArray();
                if(bases.Length > 1 || bases.Any(b => b.HasElements || b.HasAttributes)) throw new ArgumentException("Unsupported DASH BaseURL");
                if(bases.Length == 1) location = SafeUri(bases[0].Value.Trim(),location);
            }
            var templates = chain.SelectMany(e => e.Elements(ns+"SegmentTemplate")).ToArray();
            if(templates.Length == 0 || chain.Any(e=>e.Elements(ns+"SegmentTemplate").Count()>1)) throw new ArgumentException("Missing DASH template");
            var template = new XElement(ns+"SegmentTemplate");
            foreach(var inherited in templates)
            {
                foreach(var attr in inherited.Attributes()) template.SetAttributeValue(attr.Name,attr.Value);
                if(inherited.Element(ns+"SegmentTimeline") != null) { template.RemoveNodes(); template.Add(new XElement(inherited.Element(ns+"SegmentTimeline")!)); }
            }
            string Expand(string value)
            {
                var id = rep.Attribute("id")?.Value ?? ""; var bandwidth = rep.Attribute("bandwidth")?.Value ?? "";
                if(!Regex.IsMatch(id,@"^[A-Za-z0-9_-]{1,80}$") || Integer(bandwidth) <= 0) throw new ArgumentException("Invalid representation");
                return value.Replace("$RepresentationID$",id).Replace("$Bandwidth$",bandwidth);
            }
            string init = Expand(template.Attribute("initialization")?.Value ?? "");
            string media = Expand(template.Attribute("media")?.Value ?? ""); var number = Number.Match(media);
            if(init.Length == 0 || init.Contains('$') || !number.Success || Number.Matches(media).Count != 1 || Number.Replace(media,"").Contains('$')) throw new ArgumentException("Unsupported DASH template token");
            int width = number.Groups[1].Success ? int.Parse(number.Groups[1].Value,CultureInfo.InvariantCulture) : 0;
            if(width > 10) throw new ArgumentException("Unsupported DASH number width");
            var initUri = SafeUri(init,location); var mediaUri = SafeUri(Number.Replace(media,"1"),location);
            // Retain the validated absolute directory/query while substituting only a numeric path token.
            string absoluteMedia = new Uri(location,Number.Replace(media,"DASHNUMBERPLACEHOLDER")).AbsoluteUri;
            if(!new Uri(absoluteMedia).AbsolutePath.Contains("DASHNUMBERPLACEHOLDER",StringComparison.Ordinal)) throw new ArgumentException("Unsupported DASH media location");
            long scale = Integer(template.Attribute("timescale")?.Value,1), first = Integer(template.Attribute("startNumber")?.Value,1), count = 0;
            if(scale <= 0 || first < 0) throw new ArgumentException("Invalid DASH bounds");
            var timeline = template.Element(ns+"SegmentTimeline");
            if(timeline != null)
            {
                long elapsed = 0;
                foreach(var segment in timeline.Elements())
                {
                    if(segment.Name != ns+"S" || segment.HasElements) throw new ArgumentException("Invalid DASH timeline");
                    long d = Integer(segment.Attribute("d")?.Value), r = Integer(segment.Attribute("r")?.Value), t = Integer(segment.Attribute("t")?.Value,elapsed);
                    if(d <= 0 || r > 19999 || t < elapsed) throw new ArgumentException("Invalid DASH timeline");
                    count = checked(count+r+1); elapsed = checked(t+checked(d*(r+1)));
                    if(elapsed/(double)scale > 86400 || count > 20000) throw new ArgumentException("DASH timeline exceeds bounds");
                }
            }
            else { long d = Integer(template.Attribute("duration")?.Value); if(d <= 0) throw new ArgumentException("Unbounded DASH template"); count = (long)Math.Ceiling(duration*scale/d); }
            total = checked(total+count); if(count < 1 || total > 20000) throw new ArgumentException("DASH segment limit");
            string rid = resources.Count.ToString(CultureInfo.InvariantCulture);
            resources.Add(rid,new Resource(initUri,absoluteMedia,first,checked(first+count-1),width));
            template.SetAttributeValue("initialization",prefix+rid+"/init"); template.SetAttributeValue("media",prefix+rid+"/$Number$");
            rep.Elements(ns+"SegmentTemplate").Remove(); rep.Add(template);
            var codec = chain.Select(e=>e.Attribute("codecs")?.Value).LastOrDefault(v=>v!=null);
            if(string.IsNullOrWhiteSpace(codec) || codec.Length>128 || !Regex.IsMatch(codec,@"^[A-Za-z0-9., _-]+$")) throw new ArgumentException("Invalid DASH codecs");
            var kind = chain.Select(e=>e.Attribute("contentType")?.Value ?? e.Attribute("mimeType")?.Value).LastOrDefault(v=>v!=null);
            if(kind == "video" || kind?.StartsWith("video/",StringComparison.Ordinal) == true || kind == null && Regex.IsMatch(codec,@"^(avc[13]|hev1|hvc1|vp09|av01)\.")) codecs.Add(codec);
        }
        root.Descendants(ns+"BaseURL").Remove();
        root.Descendants(ns+"SegmentTemplate").Where(t=>t.Parent?.Name != ns+"Representation").Remove();
        var entry = new Entry(Encoding.UTF8.GetBytes(doc.ToString(SaveOptions.DisableFormatting)),resources,clock().AddHours(1),new CancellationTokenSource());
        lock(gate) { if(disposed) { entry.Cancel.Dispose(); throw new ObjectDisposedException(nameof(DashRelay)); } if(entries.Count >= 8) throw new ArgumentException("DASH registration limit"); entries.Add(token,entry); }
        return new DashStreamRegistration(prefix+"manifest.mpd",codecs.ToArray());
    }
    public void Clear()
    {
        lock(gate) { foreach(var entry in entries.Values) { entry.Cancel.Cancel(); /* In-flight requests may still link this token. */ } entries.Clear(); }
    }
    public void Dispose() { lock(gate) { if(disposed)return; disposed=true; Clear(); } client.Dispose(); }
    public async Task Handle(HttpListenerContext context, CancellationToken shutdown)
    {
        var response = context.Response; int status = 404; byte[] bytes = Array.Empty<byte>(); string type = "application/octet-stream";
        try
        {
            var request = context.Request; var path = request.Url!.AbsolutePath.Split('/'); Entry? entry;
            if(request.HttpMethod is not ("GET" or "HEAD")) { status=405; }
            else if(request.Url.Query.Length != 0 || path.Length < 5) { status=404; }
            else
            {
                lock(gate) entries.TryGetValue(path[3],out entry);
                if(entry != null)
                {
                    if(clock() >= entry.Expires) { entry.Cancel.Cancel(); status=410; }
                    else if(path.Length == 5 && path[4] == "manifest.mpd") { bytes=entry.Manifest; type="application/dash+xml"; status=200; }
                    else if(path.Length == 6 && entry.Resources.TryGetValue(path[4],out var resource))
                    {
                        Uri? uri = null;
                        if(path[5] == "init") uri=resource.Init;
                        else if(Regex.IsMatch(path[5],@"^[0-9]{1,12}$") && long.TryParse(path[5],out var number) && number>=resource.First && number<=resource.Last) uri=new Uri(resource.Media.Replace("DASHNUMBERPLACEHOLDER",number.ToString(resource.Width == 0 ? "D" : "D"+resource.Width,CultureInfo.InvariantCulture)));
                        if(uri!=null)
                        {
                            string? range = request.Headers["Range"];
                            if(range!=null && !ValidRange(range)) status=416;
                            else
                            {
                                using var timeout=CancellationTokenSource.CreateLinkedTokenSource(shutdown,entry.Cancel.Token); timeout.CancelAfter(entry.Expires-clock() < TimeSpan.FromSeconds(15) ? entry.Expires-clock() : TimeSpan.FromSeconds(15));
                                if(!await slots.WaitAsync(0,timeout.Token).ConfigureAwait(false)) status=429;
                                else try
                                {
                                    using var upstream=new HttpRequestMessage(HttpMethod.Get,uri);
                                    upstream.Headers.Referrer=new Uri("https://vidlink.pro/"); upstream.Headers.Add("Origin","https://vidlink.pro");
                                    if(range!=null) upstream.Headers.TryAddWithoutValidation("Range",range);
                                    using var result=await client.SendAsync(upstream,HttpCompletionOption.ResponseHeadersRead,timeout.Token).ConfigureAwait(false);
                                    if(result.StatusCode is not (HttpStatusCode.OK or HttpStatusCode.PartialContent)) status=502;
                                    else if(result.Content.Headers.ContentLength > Limit) status=502;
                                    else
                                    {
                                        using var input=await result.Content.ReadAsStreamAsync(timeout.Token).ConfigureAwait(false); using var output=new MemoryStream(); var buffer=new byte[32768]; int read;
                                        while((read=await input.ReadAsync(buffer.AsMemory(),timeout.Token).ConfigureAwait(false))>0) { if(output.Length+read>Limit)throw new IOException(); output.Write(buffer,0,read); }
                                        bytes=output.ToArray(); status=(int)result.StatusCode;
                                        if(result.Content.Headers.ContentRange != null) response.Headers["Content-Range"]=result.Content.Headers.ContentRange.ToString();
                                    }
                                }
                                finally { slots.Release(); }
                            }
                        }
                    }
                }
            }
        }
        catch(OperationCanceledException) { status=504; bytes=Array.Empty<byte>(); }
        catch { status=502; bytes=Array.Empty<byte>(); }
        try
        {
            response.StatusCode=status; response.ContentType=type; response.Headers["Cache-Control"]="no-store"; response.Headers["X-Content-Type-Options"]="nosniff"; response.Headers["Referrer-Policy"]="no-referrer"; response.ContentLength64=bytes.Length;
            using var writeTimeout=CancellationTokenSource.CreateLinkedTokenSource(shutdown); writeTimeout.CancelAfter(TimeSpan.FromSeconds(15));
            if(context.Request.HttpMethod!="HEAD") await response.OutputStream.WriteAsync(bytes.AsMemory(),writeTimeout.Token).ConfigureAwait(false); response.Close();
        }
        catch { response.Abort(); }
    }
    private static bool ValidRange(string value)
    {
        var match=Regex.Match(value,@"^bytes=([0-9]{1,12})-([0-9]{1,12})$");
        return match.Success && long.TryParse(match.Groups[1].Value,out var start) && long.TryParse(match.Groups[2].Value,out var end) && end>=start && end-start<Limit;
    }
}
