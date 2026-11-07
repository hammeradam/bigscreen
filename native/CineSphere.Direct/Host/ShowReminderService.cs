using System;
using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace CineSphere.Direct.Host;

// Credentials stay in the native app's private data directory, never in WebView state.
public sealed class ShowReminderService : IDisposable
{
    private sealed record Credentials(string Origin, string Token);
    private readonly string? path;
    private readonly HttpClient client;
    private readonly SemaphoreSlim gate = new(1);
    private Credentials? credentials;
    public ShowReminderService(string? directory, HttpMessageHandler? handler = null)
    {
        path = directory == null ? null : Path.Combine(directory, "show-reminders.json");
        client = new HttpClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(4) };
        try
        {
            if (path != null && File.Exists(path))
            {
                var saved = JsonSerializer.Deserialize<Credentials>(File.ReadAllText(path));
                if (saved != null && ValidOrigin(saved.Origin) && Regex.IsMatch(saved.Token, "^[a-f0-9]{64}$")) credentials = saved;
            }
        }
        catch { }
    }
    private static bool ValidOrigin(string value) => value.Length <= 512 && Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == "https" && uri.AbsolutePath == "/" && uri.Query == "" && uri.Fragment == "" && uri.UserInfo == "";
    public async Task<object> Route(string path, JsonElement body)
    {
        await gate.WaitAsync().ConfigureAwait(false);
        try
        {
            if (path == "/tv/reminders/status") return new { configured = credentials != null };
            if (this.path == null) throw new InvalidOperationException("Private storage unavailable.");
            if (path == "/tv/reminders/connect")
            {
                string origin = body.GetProperty("origin").GetString() ?? "";
                string timezone = body.GetProperty("timezone").GetString() ?? "UTC";
                if (!ValidOrigin(origin)) throw new ArgumentException("HTTPS origin required.");
                if (credentials != null) throw new InvalidOperationException("Disconnect the existing service first.");
                var enrollment = await Send(origin, "/v1/households", new { timezone }, null).ConfigureAwait(false);
                string token = enrollment.GetProperty("token").GetString() ?? "";
                if (!Regex.IsMatch(token, "^[a-f0-9]{64}$")) throw new InvalidOperationException("Invalid enrollment response.");
                var next = new Credentials(origin.TrimEnd('/'), token);
                File.WriteAllText(this.path + ".tmp", JsonSerializer.Serialize(next));
                File.Move(this.path + ".tmp", this.path, true);
                credentials = next;
                return new { configured = true };
            }
            var saved = credentials ?? throw new InvalidOperationException("Reminder service not configured.");
            if (path == "/tv/reminders/sync") return await Send(saved.Origin, "/v1/sync", body, saved.Token).ConfigureAwait(false);
            if (path == "/tv/reminders/ack") { await Send(saved.Origin, "/v1/inbox/ack", body, saved.Token).ConfigureAwait(false); return new { ok = true }; }
            if (path == "/tv/reminders/disconnect")
            {
                await Send(saved.Origin, "/v1/household", null, saved.Token, HttpMethod.Delete).ConfigureAwait(false);
                File.Delete(this.path); credentials = null; return new { configured = false };
            }
            throw new ArgumentException("Unknown reminder operation.");
        }
        finally { gate.Release(); }
    }
    private async Task<JsonElement> Send(string origin, string path, object? body, string? token, HttpMethod? method = null)
    {
        using var request = new HttpRequestMessage(method ?? HttpMethod.Post, origin.TrimEnd('/') + path);
        if (token != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(4));
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token).ConfigureAwait(false);
        response.EnsureSuccessStatusCode();
        if (response.StatusCode == System.Net.HttpStatusCode.NoContent) return JsonSerializer.SerializeToElement(new { ok = true });
        if (response.Content.Headers.ContentLength > 1_000_000) throw new InvalidOperationException("Response too large.");
        using var stream = await response.Content.ReadAsStreamAsync().ConfigureAwait(false);
        using var bytes = new MemoryStream();
        var buffer = new byte[4096]; int count;
        while ((count = await stream.ReadAsync(buffer.AsMemory(), timeout.Token).ConfigureAwait(false)) > 0)
        {
            if(bytes.Length + count > 1_000_000) throw new InvalidOperationException("Response too large.");
            bytes.Write(buffer,0,count);
        }
        using var document = JsonDocument.Parse(bytes.ToArray());
        return document.RootElement.Clone();
    }
    public void Dispose() { client.Dispose(); }
}
