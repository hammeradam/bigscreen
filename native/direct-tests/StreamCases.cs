using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using CineSphere.Direct.Remote;

internal static class StreamCases
{
    private static async Task<(string Name, string Data)> ReadEvent(StreamReader reader)
    {
        string? name = null;
        var data = new StringBuilder();
        while (true)
        {
            var lineTask = reader.ReadLineAsync();
            if (await Task.WhenAny(lineTask, Task.Delay(5000)) != lineTask)
                throw new TimeoutException("stream did not produce an event");
            string? line = await lineTask;
            if (line == null) return ("closed", "");
            if (line.Length == 0)
            {
                if (name != null) return (name, data.ToString());
                continue;
            }
            if (line.StartsWith("event:", StringComparison.Ordinal)) name = line[6..].Trim();
            else if (line.StartsWith("data:", StringComparison.Ordinal))
            {
                if (data.Length > 0) data.Append('\n');
                data.Append(line[5..].Trim());
            }
        }
    }
    private static async Task<JsonElement> NextState(StreamReader reader)
    {
        while (true)
        {
            var (name, data) = await ReadEvent(reader);
            if (name == "state") return JsonDocument.Parse(data).RootElement.Clone();
            if (name is "revoked" or "closed") throw new InvalidOperationException("stream ended before the next state: " + name);
        }
    }
    private static async Task<bool> WaitForEnd(StreamReader reader)
    {
        try
        {
            while (true)
            {
                var (name, _) = await ReadEvent(reader);
                if (name is "revoked" or "closed") return true;
            }
        }
        catch (TimeoutException) { return false; }
    }
    private sealed class StalledOutput : MemoryStream
    {
        public override Task WriteAsync(byte[] buffer, int offset, int count, CancellationToken token) => Task.Delay(TimeSpan.FromSeconds(10), CancellationToken.None);
    }
    private static async Task SlowWrite(Action<bool, string> check)
    {
        using var output = new StalledOutput();
        var elapsed = System.Diagnostics.Stopwatch.StartNew();
        bool cancelled = false;
        try { await CineSphere.Direct.RemoteServer.WriteEvent(output, "ping", "{}", CancellationToken.None); }
        catch (OperationCanceledException) { cancelled = true; }
        check(cancelled && elapsed.Elapsed < TimeSpan.FromSeconds(8), "stalled event output is bounded by the write deadline");
    }
    private static async Task Admission(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        string token = await fixture.Pair(check);
        var responses = new List<HttpResponseMessage>();
        try
        {
            for (int i = 0; i < 3; i++)
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, "/api/events");
                request.Headers.Authorization = new("Bearer", token);
                var response = await fixture.Client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
                responses.Add(response);
                check(i < 2 ? response.IsSuccessStatusCode : response.StatusCode == HttpStatusCode.TooManyRequests, "stream admission bounds duplicate phone connections");
            }
            check((await fixture.Send("/tv/status", tv: true)).IsSuccessStatusCode, "stream saturation leaves TV controls available");
        }
        finally { fixture.Server.SetActive(false); foreach (var response in responses) response.Dispose(); }
    }
    private static async Task SleepAndWake(Action<bool, string> check)
    {
        using var fixture = new DirectFixture();
        string token = await fixture.Pair(check);
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/events");
        request.Headers.Authorization = new("Bearer", token);
        using var response = await fixture.Client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync());
        await NextState(reader);
        fixture.Server.SetActive(false);
        var terminal = await ReadEvent(reader);
        check(terminal.Name == "sleeping", "host suspension sends sleeping, not revocation");
        check((await fixture.Send("/api/state", token: token)).StatusCode == HttpStatusCode.ServiceUnavailable, "sleep keeps the remembered bearer");
        fixture.Server.SetActive(true);
        check((await fixture.Send("/api/state", token: token)).IsSuccessStatusCode, "wake accepts the same streamed bearer");
    }
    public static async Task Run(Action<bool, string> check)
    {
        await SlowWrite(check);
        await Admission(check);
        await SleepAndWake(check);
        using var fixture = new DirectFixture();
        var token = await fixture.Pair(check, "First phone");
        var otherToken = await fixture.Pair(check, "Second phone");

        var unauthorized = await fixture.Send("/api/events");
        check(unauthorized.StatusCode == HttpStatusCode.Unauthorized, "the stream rejects an unpaired phone");

        var request = new HttpRequestMessage(HttpMethod.Get, "/api/events");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
        var response = await fixture.Client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
        check(response.IsSuccessStatusCode, "the stream accepts a paired phone");
        check(response.Content.Headers.ContentType?.MediaType == "text/event-stream", "the stream uses an event-stream content type");
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync());

        var otherRequest = new HttpRequestMessage(HttpMethod.Get, "/api/events");
        otherRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", otherToken);
        otherRequest.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
        var otherResponse = await fixture.Client.SendAsync(otherRequest, HttpCompletionOption.ResponseHeadersRead);
        check(otherResponse.IsSuccessStatusCode, "a second phone can stream at the same time");
        using var otherReader = new StreamReader(await otherResponse.Content.ReadAsStreamAsync());

        var first = await NextState(reader);
        check(first.GetProperty("protocolVersion").GetInt32() == RemoteProtocol.Version, "the first stream state carries the protocol version");
        check(first.GetProperty("mode").GetString() == "app", "the first stream state reports app mode");
        var otherFirst = await NextState(otherReader);
        check(otherFirst.GetProperty("mode").GetString() == "app", "the second stream gets its own initial state");

        await fixture.Json(await fixture.Send("/tv/state", new { title = "Streamed title", notice = "Starting next episode…", fields = new[] { new { id = "search", label = "Search", type = "search" } } }, tv: true), check);
        var changed = await NextState(reader);
        check(changed.GetProperty("title").GetString() == "Streamed title", "an app state change is pushed without a client request");
        check(changed.GetProperty("fields").GetArrayLength() == 1, "pushed state carries the current fields");
        check(changed.GetProperty("notice").GetString() == "Starting next episode…", "the first stream receives the notice");
        var otherChanged = await NextState(otherReader);
        check(otherChanged.GetProperty("title").GetString() == "Streamed title", "a push reaches every connected phone, not just one");
        check(otherChanged.GetProperty("notice").GetString() == "Starting next episode…", "every connected phone receives the same notice");
        var polled = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        check(polled.GetProperty("notice").GetString() == "Starting next episode…", "polling state does not consume another phone's notice");

        fixture.Server.UpdateProviderState("Provider stream");
        var provider = await NextState(reader);
        check(provider.GetProperty("mode").GetString() == "provider" && provider.GetProperty("title").GetString() == "Provider stream", "a provider change is pushed");

        var status = await fixture.Json(await fixture.Send("/tv/status", tv: true), check);
        var listed = status.GetProperty("phones").EnumerateArray().ToArray();
        string secondId = listed.Single(p => p.GetProperty("name").GetString() == "Second phone").GetProperty("id").GetString()!;
        string firstId = listed.Single(p => p.GetProperty("name").GetString() == "First phone").GetProperty("id").GetString()!;

        var other = await fixture.Send("/tv/disconnect", new { id = secondId }, tv: true);
        check(other.IsSuccessStatusCode, "the TV can forget a second phone");
        check((await fixture.Send("/api/state", token: otherToken)).StatusCode == HttpStatusCode.Unauthorized, "the forgotten phone loses access");
        check(await WaitForEnd(otherReader), "forgetting a phone ends only its own stream");
        fixture.Server.UpdateProviderState("Stream survives");
        var surviving = await NextState(reader);
        check(surviving.GetProperty("title").GetString() == "Stream survives", "forgetting another phone keeps the first stream open");
        check((await fixture.Send("/api/state", token: token)).IsSuccessStatusCode, "the streamed phone still authorizes after the other is forgotten");

        var disconnected = await fixture.Send("/tv/disconnect", new { id = firstId }, tv: true);
        check(disconnected.IsSuccessStatusCode, "the TV can revoke the streamed phone");
        check(await WaitForEnd(reader), "revoking the phone ends the stream");
    }
}
