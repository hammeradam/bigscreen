using System;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Xml.Linq;

namespace CineSphere.Direct.Host;

// Talk only to this TV's own network services; never to a phone-supplied host.
public sealed class NetworkDeviceControls : IDeviceControls
{
    private readonly HttpClient http;
    private readonly Action<string> remoteKey;
    private readonly string tokenPath;
    private readonly string serviceHost;
    public string RemoteStatus { get; private set; } = "idle";
    public string? LastError
    {
        get; private set;
    }
    private DeviceVolume? cached;
    private DateTime readAt;
    public NetworkDeviceControls(string dataDirectory, HttpClient? client = null, Action<string>? sendKey = null)
    {
        remoteKey = sendKey ?? SendRemoteKey;
        serviceHost = NetworkInterface.GetAllNetworkInterfaces()
            .Where(n => n.OperationalStatus == OperationalStatus.Up)
            .SelectMany(n => n.GetIPProperties().UnicastAddresses)
            .Select(a => a.Address)
            .FirstOrDefault(a => a.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(a))?.ToString() ?? "127.0.0.1";
        tokenPath = Path.Combine(dataDirectory, "tv-remote-token");
        http = client ?? new HttpClient(new SocketsHttpHandler { UseProxy = false }) { BaseAddress = new Uri("http://" + serviceHost + ":9197"), Timeout = TimeSpan.FromSeconds(2) };
    }
    public bool PowerAvailable => true;
    private string Soap(string action, string args, string result = "")
    {
        const string service = "urn:schemas-upnp-org:service:RenderingControl:1";
        using var request = new HttpRequestMessage(HttpMethod.Post, "/upnp/control/RenderingControl1");
        request.Headers.Add("SOAPACTION", "\"" + service + "#" + action + "\"");
        request.Content = new StringContent("<s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\"><s:Body><u:" + action + " xmlns:u=\"" + service + "\"><InstanceID>0</InstanceID><Channel>Master</Channel>" + args + "</u:" + action + "></s:Body></s:Envelope>", Encoding.UTF8, "text/xml");
        using var response = http.SendAsync(request).GetAwaiter().GetResult();
        if (!response.IsSuccessStatusCode)
            throw new IOException(serviceHost + " " + (int)response.StatusCode + " " + response.Content.ReadAsStringAsync().GetAwaiter().GetResult());
        var document = XDocument.Parse(response.Content.ReadAsStringAsync().GetAwaiter().GetResult());
        return result.Length == 0 ? "" : document.Descendants().First(e => e.Name.LocalName == result).Value;
    }
    public DeviceVolume? Volume()
    {
        if ((DateTime.UtcNow - readAt).TotalSeconds < 2)
            return cached;
        readAt = DateTime.UtcNow;
        try
        {
            int level = int.Parse(Soap("GetVolume", "", "CurrentVolume"));
            bool muted = Soap("GetMute", "", "CurrentMute") == "1";
            LastError = null;
            cached = new DeviceVolume(Math.Clamp(level, 0, 100), 100, muted);
        }
        catch (Exception ex) { cached = null; LastError = ex.Message; readAt = DateTime.UtcNow.AddSeconds(28); }
        return cached;
    }
    public void AdjustVolume(string action)
    {
        try
        {
            readAt = default;
            var current = Volume();
            if (current == null)
            {
                remoteKey(action == "up" ? "KEY_VOLUP" : action == "down" ? "KEY_VOLDOWN" : "KEY_MUTE");
                return;
            }
            if (action == "mute")
                Soap("SetMute", "<DesiredMute>" + (current.Muted ? "0" : "1") + "</DesiredMute>");
            else
                Soap("SetVolume", "<DesiredVolume>" + Math.Clamp(current.Level + (action == "up" ? 1 : -1), 0, 100) + "</DesiredVolume>");
            readAt = default;
        }
        catch (Exception ex) { throw new DeviceControlException("Changing TV volume failed: " + ex.Message); }
    }
    private Task<ClientWebSocket>? authorization;
    public Task<ClientWebSocket> BeginAuthorization()
    {
        if (authorization == null || authorization.IsFaulted || authorization.IsCanceled)
            authorization = AuthorizeRemote();
        return authorization;
    }
    public void PowerOff() => remoteKey("KEY_POWEROFF");
    private void SendRemoteKey(string key)
    {
        var pendingAuthorization = BeginAuthorization();
        if (!pendingAuthorization.IsCompleted && File.Exists(tokenPath))
        {
            try
            {
                pendingAuthorization.Wait(500);
            }
            catch { /* Report the authorization failure below. */ }
        }
        if (!pendingAuthorization.IsCompleted)
            throw new DeviceControlException("Allow CineSphere Direct in the TV remote-access prompt, then retry the control.");
        try
        {
            using var socket = pendingAuthorization.GetAwaiter().GetResult();
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
            var command = Encoding.UTF8.GetBytes("{\"method\":\"ms.remote.control\",\"params\":{\"Cmd\":\"Click\",\"DataOfCmd\":\"" + key + "\",\"Option\":\"false\",\"TypeOfRemote\":\"SendRemoteKey\"}}");
            socket.SendAsync(new ArraySegment<byte>(command), WebSocketMessageType.Text, true, timeout.Token).GetAwaiter().GetResult();
        }
        catch (Exception ex) { throw new DeviceControlException("TV remote control failed: " + ex.Message); }
        finally { authorization = null; }
    }
    private async Task<ClientWebSocket> AuthorizeRemote()
    {
        RemoteStatus = "connecting";
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(60));
        var socket = new ClientWebSocket();
        // The TV uses a self-signed certificate. Pin this local TV's certificate
        // on first use, and reject a changed certificate on later connections.
        string pinPath = tokenPath + ".certificate";
        socket.Options.RemoteCertificateValidationCallback = (_, certificate, _, _) =>
        {
            if (certificate == null)
                return false;
            string fingerprint = Convert.ToHexString(SHA256.HashData(certificate.GetRawCertData()));
            if (File.Exists(pinPath))
                return File.ReadAllText(pinPath) == fingerprint;
            File.WriteAllText(pinPath, fingerprint);
            return true;
        };
        try
        {
            string name = Uri.EscapeDataString(Convert.ToBase64String(Encoding.UTF8.GetBytes("CineSphere Direct")));
            string token = File.Exists(tokenPath) ? "&token=" + Uri.EscapeDataString(File.ReadAllText(tokenPath)) : "";
            await socket.ConnectAsync(new Uri("wss://" + serviceHost + ":8002/api/v2/channels/samsung.remote.control?name=" + name + token), timeout.Token);
            RemoteStatus = "waiting-for-authorization";
            var buffer = new byte[16384];
            while (true)
            {
                using var message = new MemoryStream();
                WebSocketReceiveResult frame;
                do
                {
                    frame = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), timeout.Token);
                    if (frame.MessageType == WebSocketMessageType.Close)
                        throw new IOException("Remote connection closed");
                    message.Write(buffer, 0, frame.Count);
                    if (message.Length > 65536)
                        throw new IOException("Remote message too large");
                } while (!frame.EndOfMessage);
                using var json = JsonDocument.Parse(message.ToArray());
                if (!json.RootElement.TryGetProperty("event", out var evt))
                    continue;
                if (evt.GetString() == "ms.channel.unauthorized")
                {
                    if (File.Exists(tokenPath))
                        File.Delete(tokenPath);
                    throw new IOException("Remote authorization refused");
                }
                if (evt.GetString() != "ms.channel.connect")
                    continue;
                if (json.RootElement.TryGetProperty("data", out var data) && data.TryGetProperty("token", out var issued))
                    File.WriteAllText(tokenPath, issued.ToString());
                RemoteStatus = "authorized";
                return socket;
            }
        }
        catch (Exception ex) { RemoteStatus = "failed: " + ex.GetBaseException().GetType().Name + ": " + ex.GetBaseException().Message; socket.Dispose(); throw; }
    }
}
