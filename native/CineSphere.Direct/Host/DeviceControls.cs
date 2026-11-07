using System;

namespace CineSphere.Direct.Host;

// The phone can adjust the TV's media volume and turn the screen off. The
// platform rules differ by model, so every failure is reported back to the
// phone instead of leaking a native exception or killing the host.
public sealed record DeviceVolume(int Level, int Max, bool Muted);

public interface IDeviceControls
{
    bool PowerAvailable { get; }
    DeviceVolume? Volume();
    void AdjustVolume(string action);
    void PowerOff();
}

public sealed class DeviceControlException : Exception
{
    public DeviceControlException(string message) : base(message) { }
}

// Desktop tests and non-TV hosts have no audio or power service. Commands fail
// with a readable message and the phone hides the unavailable controls.
public sealed class UnavailableDeviceControls : IDeviceControls
{
    public bool PowerAvailable => false;
    public DeviceVolume? Volume() => null;
    public void AdjustVolume(string action) => throw new DeviceControlException("Volume control is not available on this device.");
    public void PowerOff() => throw new DeviceControlException("Power off is not available on this device.");
}
