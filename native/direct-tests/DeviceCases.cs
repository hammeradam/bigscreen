using System.Net;
using System.Text.Json;
using CineSphere.Direct.Host;

internal sealed class FakeDeviceControls : IDeviceControls
{
    public List<string> Actions { get; } = new();
    public bool PowerCalled { get; private set; }
    public bool PowerAvailable { get; set; } = true;
    public DeviceVolume VolumeState { get; set; } = new(10, 100, false);

    public DeviceVolume? Volume() => VolumeState;

    public void AdjustVolume(string action)
    {
        Actions.Add(action);
        VolumeState = action switch
        {
            "up" => VolumeState with { Level = Math.Min(VolumeState.Max, VolumeState.Level + 1), Muted = false },
            "down" => VolumeState with { Level = Math.Max(0, VolumeState.Level - 1), Muted = false },
            _ => VolumeState with { Muted = !VolumeState.Muted }
        };
    }

    public void PowerOff() => PowerCalled = true;
}

internal static class DeviceCases
{
    public static async Task Run(Action<bool, string> check)
    {
        var handler = new VolumeService();
        using var http = new HttpClient(handler) { BaseAddress = new Uri("http://127.0.0.1:9197") };
        var network = new NetworkDeviceControls(Path.GetTempPath(), http);
        check(network.Volume() == new DeviceVolume(14, 100, false), "network volume reads TV output volume and mute");
        network.AdjustVolume("mute");
        check(network.Volume()!.Muted && handler.Level == 14, "network mute preserves the audible level");
        network.AdjustVolume("up");
        check(handler.Level == 15 && network.Volume()!.Muted, "network volume adjustment preserves TV mute");
        network.AdjustVolume("mute");
        check(!network.Volume()!.Muted && handler.Level == 15, "network unmute restores the current output level");
        var keys = new List<string>();
        using var failedHttp = new HttpClient(new FailedVolumeService()) { BaseAddress = new Uri("http://127.0.0.1:9197") };
        var fallback = new NetworkDeviceControls(Path.GetTempPath(), failedHttp, keys.Add);
        fallback.AdjustVolume("up");
        fallback.AdjustVolume("down");
        fallback.AdjustVolume("mute");
        fallback.PowerOff();
        check(keys.SequenceEqual(new[] { "KEY_VOLUP", "KEY_VOLDOWN", "KEY_MUTE", "KEY_POWEROFF" }), "unavailable volume service falls back to TV remote keys, including discrete power off");
        var device = new FakeDeviceControls();
        using var fixture = new DirectFixture(device: device);
        var token = await fixture.Pair(check);
        var state = await fixture.Json(await fixture.Send("/api/state", token: token), check);
        var controls = state.GetProperty("device");
        check(controls.GetProperty("canPowerOff").GetBoolean(), "state exposes device power availability");
        check(controls.GetProperty("volume").GetProperty("level").GetInt32() == 10, "state exposes the current media volume");

        var up = await fixture.Json(await fixture.Send("/api/command", new { type = "volume", action = "up" }, token, revision: true), check);
        check(device.Actions.Count == 1 && device.Actions[0] == "up", "volume up reaches the device controls");
        check(up.GetProperty("volume").GetProperty("level").GetInt32() == 11, "volume command reports the new level");
        check((await fixture.Json(await fixture.Send("/tv/commands", tv: true), check)).GetProperty("commands").GetArrayLength() == 0, "volume is not queued for the app");

        await fixture.Json(await fixture.Send("/api/command", new { type = "volume", action = "down" }, token, revision: true), check);
        await fixture.Json(await fixture.Send("/api/command", new { type = "volume", action = "mute" }, token, revision: true), check);
        check(device.Actions.SequenceEqual(new[] { "up", "down", "mute" }), "volume actions are applied in order");
        check(device.VolumeState.Muted, "mute toggles the device mute state");
        check((await fixture.Send("/api/command", new { type = "volume", action = "sideways" }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "an invalid volume action is rejected");

        var powered = await fixture.Send("/api/command", new { type = "power", action = "off" }, token, revision: true);
        check(powered.IsSuccessStatusCode && device.PowerCalled, "power off reaches the device controls");
        check((await fixture.Send("/api/command", new { type = "power", action = "on", text = "secret" }, token, revision: true)).StatusCode == HttpStatusCode.BadRequest, "an invalid power action is rejected");

        fixture.Server.UpdateProviderState("VidSrc player");
        var providerUp = await fixture.Send("/api/command", new { type = "volume", action = "up" }, token, revision: true);
        check(providerUp.IsSuccessStatusCode, "volume works while a provider is open");
        fixture.Server.SetAppMode();

        var blocked = new FakeDeviceControls { PowerAvailable = false };
        using var unavailable = new DirectFixture(device: blocked);
        var blockedToken = await unavailable.Pair(check, "Blocked phone");
        var blockedState = await unavailable.Json(await unavailable.Send("/api/state", token: blockedToken), check);
        check(!blockedState.GetProperty("device").GetProperty("canPowerOff").GetBoolean(), "state reflects unavailable power");
        var refused = await unavailable.Send("/api/command", new { type = "power", action = "off" }, blockedToken, revision: true);
        var refusedBody = JsonDocument.Parse(await refused.Content.ReadAsStringAsync()).RootElement;
        check(refused.StatusCode == HttpStatusCode.Conflict, "unavailable power is refused");
        check(refusedBody.GetProperty("error").GetString() == "device" && refusedBody.GetProperty("message").GetString()!.Length > 0, "a refused device command explains why");
        check(!blocked.PowerCalled, "unavailable power is never invoked");
    }
}

internal sealed class VolumeService : HttpMessageHandler
{
    public int Level = 14;
    private bool muted;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        string action = request.Headers.GetValues("SOAPACTION").Single().Split('#')[1].Trim('"');
        var doc = System.Xml.Linq.XDocument.Parse(await request.Content!.ReadAsStringAsync());
        if (action == "SetVolume") Level = int.Parse(doc.Descendants().Single(e => e.Name.LocalName == "DesiredVolume").Value);
        if (action == "SetMute") muted = doc.Descendants().Single(e => e.Name.LocalName == "DesiredMute").Value == "1";
        string result = action == "GetVolume" ? $"<CurrentVolume>{Level}</CurrentVolume>" : action == "GetMute" ? $"<CurrentMute>{(muted ? 1 : 0)}</CurrentMute>" : "";
        return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("<Envelope><Body>" + result + "</Body></Envelope>") };
    }
}

internal sealed class FailedVolumeService : HttpMessageHandler
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable) { Content = new StringContent("Unavailable") });
}
