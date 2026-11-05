using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CineSphere.Direct;
using CineSphere.Direct.Catalog;

internal sealed class DirectFixture : IDisposable
{
    public string Root { get; }
    public string AppDirectory { get; }
    public string PhoneDirectory { get; }
    public int Port { get; }
    public RemoteServer Server { get; }
    public HttpClient Client { get; }
    private bool disposed;

    public DirectFixture(
        Func<DateTimeOffset>? clock = null,
        Func<IPAddress[]>? addresses = null,
        TimeSpan? responseTimeout = null,
        TimeSpan? clientTimeout = null,
        string? advertiseHost = null,
        ICatalogSource? catalog = null,
        CineSphere.Direct.Remote.IPhoneSessionStore? store = null,
        CineSphere.Direct.Host.IDeviceControls? device = null)
    {
        Root = Path.Combine(Path.GetTempPath(), "direct-fixture-" + Guid.NewGuid());
        AppDirectory = Path.Combine(Root, "app");
        PhoneDirectory = Path.Combine(Root, "phone");
        Directory.CreateDirectory(AppDirectory);
        Directory.CreateDirectory(PhoneDirectory);
        File.WriteAllText(Path.Combine(AppDirectory, "index.html"), "<html><head></head><body>fixture</body></html>");
        File.WriteAllText(Path.Combine(PhoneDirectory, "index.html"), "<html></html>");
        Port = 19000 + Random.Shared.Next(20000);
        Server = new RemoteServer(AppDirectory, PhoneDirectory, Port, advertiseHost, clock, addresses, responseTimeout, catalog, store, device);
        Server.Start();
        Client = new HttpClient
        {
            BaseAddress = new Uri($"http://127.0.0.1:{Port}"),
            Timeout = clientTimeout ?? TimeSpan.FromSeconds(100),
        };
    }

    public async Task<HttpResponseMessage> Send(
        string path,
        object? body = null,
        string? token = null,
        bool tv = false,
        bool revision = false)
    {
        if (path == "/api/command" && revision && body != null)
        {
            var node = JsonSerializer.SerializeToNode(body)!.AsObject();
            if (!node.ContainsKey("hostRevision")) node["hostRevision"] = Server.HostRevision;
            body = node;
        }
        var request = new HttpRequestMessage(body == null ? HttpMethod.Get : HttpMethod.Post, path);
        if (body != null) request.Content = JsonContent.Create(body);
        if (token != null) request.Headers.Authorization = new("Bearer", token);
        if (tv) request.Headers.Add("X-CineSphere-TV", "1");
        return await Client.SendAsync(request);
    }

    public async Task<JsonElement> Json(HttpResponseMessage response, Action<bool, string> check)
    {
        var body = await response.Content.ReadAsStringAsync();
        check(response.IsSuccessStatusCode, "HTTP success: " + body);
        return JsonDocument.Parse(body).RootElement.Clone();
    }

    public async Task<(string id, string pending)> RequestPairing(
        Action<bool, string> check,
        string name = "Test phone")
    {
        var pairing = await Json(await Send("/tv/pairing", new { }, tv: true), check);
        var challenge = pairing.GetProperty("pairing").GetProperty("url").GetString()!.Split("#pair=")[1];
        var request = await Json(await Send("/api/pair", new { code = challenge, name }), check);
        return (request.GetProperty("requestId").GetString()!, request.GetProperty("requestToken").GetString()!);
    }

    public async Task<string> Pair(Action<bool, string> check, string name = "Test phone")
    {
        var (id, pending) = await RequestPairing(check, name);
        await Json(await Send("/tv/approve", new { id }, tv: true), check);
        return (await Json(await Send("/api/pair/" + id, token: pending), check)).GetProperty("token").GetString()!;
    }

    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        Client.Dispose();
        Server.Dispose();
        Directory.Delete(Root, true);
    }
}
