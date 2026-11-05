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
