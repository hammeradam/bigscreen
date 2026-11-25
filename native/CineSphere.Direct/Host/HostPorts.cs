using System;
using System.Collections.Generic;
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
    void SetProviderCoverArtwork(string? url);
    void ShowProviderCover();
    void HideProviderCover();
    void PlacePointer(int x, int y);
    void ShowBanner(string message);
    void HideBanner();
    void Exit();
}
public interface IUiScheduler { IDisposable Schedule(TimeSpan delay, Action action); }
// Playback read from the provider page. Present is false when the page exposes
// no top-level video (for example, when it failed over to a cross-origin frame).
public sealed record HostPlayback(bool Present, bool Playing, double Time, double Duration, bool Muted)
{
    public bool PersistProgress { get; init; } = true;
}
public sealed record HostNowPlaying(string Title, string? Poster, string Type, int? Season, int? Episode, string? EpisodeTitle, bool HasNext);
// Published by the app just before it opens a provider. It is activated only
// for the launch id it names, so a stale page can never caption a new provider.
public sealed record HostProviderContext(string LaunchId, HostNowPlaying NowPlaying, string TitleType, long TitleId, int? NextSeason, int? NextEpisode, string? Artwork = null);
public sealed record HostCatalogAuth(string Token, string Language);
public sealed record HostProgressEntry(string Key, bool Watched, long UpdatedAt);
public interface IHostRemote
{
    void RecordNativeTick();
    long RecordKeyReceived();
    void RecordKeyAcknowledged(long id);
    void ReportNativeInput(string value);
    void ReportProviderPage(string value);
    void ReportProviderPlayback(HostPlayback value);
    void SetProviderContext(HostProviderContext value);
    HostProviderContext? ActivateProviderContext(string launchId);
    void SetCatalogAuth(HostCatalogAuth? value);
    void SetLibrary(System.Text.Json.JsonElement value);
    void SetProgress(IReadOnlyList<HostProgressEntry> value);
    void PublishHostHealth(HostHealth value);
    void SetActive(bool value);
    void SetAppMode();
    void UpdateProviderState(string value);
    bool TryDequeueExit();
    bool TryDequeueNative(out RemoteCommand command);
    bool TryDequeueProviderLaunch(out ProviderLaunchRequest launch);
    bool TryDequeueNext(out ProviderNextTarget target);
    bool IsLaunchCancelled(string launchId);
}
