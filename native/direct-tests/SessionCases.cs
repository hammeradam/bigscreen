using System.Net;
using CineSphere.Direct.Remote;

internal static class SessionCases
{
    public static async Task Run(Action<bool, string> check)
    {
        var now = DateTimeOffset.UtcNow;
        var store = new FakeStore();
        string token;
        using (var first = new DirectFixture(clock: () => now, store: store))
        {
            token = await first.Pair(check);
            check(store.Record?.Token == token && store.Record?.Name == "Test phone", "approval saves the session record");
        }
        using (var second = new DirectFixture(clock: () => now, store: store))
        {
            check((await second.Json(await second.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "a stored session survives a restart");
            check((await second.Send("/api/state", token: token)).IsSuccessStatusCode, "the stored token still authorizes");
            store.Saves = 0;
            now = now.AddHours(2);
            await second.Json(await second.Send("/api/state", token: token), check);
            check(store.Saves == 1 && store.Record!.LastUsed == now.ToUnixTimeMilliseconds(), "a used session slides its expiry");
            store.Saves = 0;
            now = now.AddMinutes(30);
            await second.Json(await second.Send("/api/state", token: token), check);
            check(store.Saves == 0, "touch writes are throttled to one per hour");
        }
        now = now.AddDays(31);
        using (var expired = new DirectFixture(clock: () => now, store: store))
        {
            check(!(await expired.Json(await expired.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "an expired record is not restored");
            check((await expired.Send("/api/state", token: token)).StatusCode == HttpStatusCode.Unauthorized, "an expired token is rejected");
        }

        now = DateTimeOffset.UtcNow;
        store.Record = null;
        using (var paused = new DirectFixture(clock: () => now, store: store))
        {
            token = await paused.Pair(check);
            paused.Server.SetActive(false);
            check((await paused.Send("/api/state", token: token)).StatusCode == HttpStatusCode.ServiceUnavailable, "a paused app answers 503 for a valid token");
            check((await paused.Send("/api/state", token: "wrong")).StatusCode == HttpStatusCode.Unauthorized, "a wrong token is still 401 while paused");
            check((await paused.Send("/api/disconnect", new { }, token)).IsSuccessStatusCode, "a paused app honors Disconnect");
            check(store.Record == null, "revoke clears the stored record");
        }

        store.Record = null;
        using (var replace = new DirectFixture(clock: () => now, store: store))
        {
            string firstToken = await replace.Pair(check);
            string secondToken = await replace.Pair(check);
            check(secondToken != firstToken, "a second pairing issues a new token");
            check(store.Record?.Token == secondToken, "a second pairing replaces the stored record");
            check((await replace.Send("/api/state", token: firstToken)).StatusCode == HttpStatusCode.Unauthorized, "the replaced token no longer works");
        }

        now = DateTimeOffset.UtcNow;
        store.Record = null;
        using (var live = new DirectFixture(clock: () => now, store: store))
        {
            var liveToken = await live.Pair(check);
            now = now.AddDays(31);
            check((await live.Send("/api/state", token: liveToken)).StatusCode == HttpStatusCode.Unauthorized, "an expired live session is rejected");
            check(store.Record == null, "an expired live session clears the record");
        }

        now = DateTimeOffset.UtcNow;
        store.Record = new PhoneSessionRecord("bad", "Phone", long.MaxValue);
        using (var invalid = new DirectFixture(clock: () => now, store: store))
        {
            check(!(await invalid.Json(await invalid.Send("/tv/status", tv: true), check)).GetProperty("paired").GetBoolean(), "an out-of-range timestamp is ignored");
            check(store.Record == null, "an out-of-range timestamp is cleared");
        }

        var directory = Path.Combine(Path.GetTempPath(), "phone-session-" + Guid.NewGuid());
        Directory.CreateDirectory(directory);
        try
        {
            string path = Path.Combine(directory, "phone-session.json");
            File.WriteAllText(path, "not json");
            check(new JsonPhoneSessionStore(directory).Load() == null, "a corrupt store file is ignored");
            File.WriteAllText(path, "{\"Token\":\"x\",\"Name\":\"y\",\"LastUsed\":9223372036854775807}");
            check(new JsonPhoneSessionStore(directory).Load() == null, "an out-of-range timestamp store file is ignored");
            File.WriteAllText(path, new string('a', 5000));
            check(new JsonPhoneSessionStore(directory).Load() == null, "an oversized store file is ignored");
            var json = new JsonPhoneSessionStore(directory);
            json.Clear();
            json.Save(new PhoneSessionRecord("abc", "Phone", 5));
            check(json.Load() is { Token: "abc", Name: "Phone", LastUsed: 5 }, "the JSON store round-trips");
            json.Clear();
            check(json.Load() == null, "clearing removes the store file");
        }
        finally
        {
            Directory.Delete(directory, true);
        }
    }

    private sealed class FakeStore : IPhoneSessionStore
    {
        public PhoneSessionRecord? Record;
        public int Saves;
        public PhoneSessionRecord? Load() => Record;
        public void Save(PhoneSessionRecord record)
        {
            Record = record;
            Saves++;
        }
        public void Clear() => Record = null;
    }
}
