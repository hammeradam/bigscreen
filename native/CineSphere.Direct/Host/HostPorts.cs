using System;
using CineSphere.Direct.Remote;

namespace CineSphere.Direct.Host;

// Adapters invoke these operations and their completions on the NUI owner thread.
public interface IWebSurface
{
    void Resize();
    void Show();
    void FocusApp();
    void Load(string url);
    void EnableHardwareVideo();
    void Evaluate(string script, Action<string?>? complete = null);
}
public interface IHostChrome
{
    int Width { get; }
    int Height { get; }
    float PointerOpacity { get; }
    void ShowPointer(bool visible);
    void SetPointerOpacity(float value);
    void PlacePointer(int x, int y);
    void ShowBanner(string message);
    void HideBanner();
    void Exit();
}
public interface IUiScheduler { IDisposable Schedule(TimeSpan delay, Action action); }
// Playback read from the provider page. Present is false when the page exposes
// no top-level video (for example, when it failed over to a cross-origin frame).
public sealed record HostPlayback(bool Present, bool Playing, double Time, double Duration, bool Muted);
public interface IHostRemote
{
    void RecordNativeTick();
    long RecordKeyReceived();
    void RecordKeyAcknowledged(long id);
    void ReportNativeInput(string value);
    void ReportProviderPage(string value);
    void ReportProviderPlayback(HostPlayback value);
    void PublishHostHealth(HostHealth value);
    void SetActive(bool value);
    void SetAppMode();
    void UpdateProviderState(string value);
    bool TryDequeueExit();
    bool TryDequeueNative(out RemoteCommand command);
    bool TryDequeueProviderLaunch(out ProviderLaunchRequest launch);
    bool IsLaunchCancelled(string launchId);
}
