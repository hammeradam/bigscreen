using System;
using System.Collections.Generic;
using System.Text.Json;
using CineSphere.Cursor;
using CineSphere.Direct.Remote;

namespace CineSphere.Direct.Host;

public sealed class HostController : IDisposable
{
    public const string AppUrl = "http://127.0.0.1:9376/app/index.html";
    public const string ReturnUrl = AppUrl + "?playerReturn=1";
    private readonly IWebSurface surface;
    private readonly IHostChrome chrome;
    private readonly IHostRemote remote;
    private readonly IUiScheduler scheduler;
    private readonly Action<HostTrace> diagnostics;
    private readonly string clickScript;
    private readonly PressLatch okPress = new();
    private readonly CursorIdle cursorIdle;
    private readonly CursorMotion cursorMotion;
    private readonly List<IDisposable> deferred = new();
    private HostMode mode = HostMode.App;
    private long generation, operation;
    private int pendingEvaluations, x, y;
    private bool active = true, videoPending, hardwareVideo, disposed;
    private string? providerUrl;
    private readonly Queue<string> retiredOrder = new();
    private readonly HashSet<string> retiredUrls = new(StringComparer.Ordinal);
    private IDisposable? bannerTimer;
    private long bannerRevision;
    public HostState State => new(mode, generation, active, pendingEvaluations, deferred.Count);
    private bool ProviderMode => mode != HostMode.App;
    private bool Suspended => mode == HostMode.ProviderSuspended;

    public HostController(IWebSurface surface, IHostChrome chrome, IHostRemote remote, IUiScheduler scheduler, string clickScript, Action<HostTrace> diagnostics, Func<long>? clock = null)
    {
        this.surface = surface;
        this.chrome = chrome;
        this.remote = remote;
        this.scheduler = scheduler;
        this.clickScript = clickScript;
        this.diagnostics = diagnostics;
        cursorIdle = new CursorIdle(clock);
        cursorMotion = new CursorMotion(clock);
        Publish();
    }
    private void Trace(HostStage stage, long id = 0, string? detail = null) => diagnostics(new(DateTimeOffset.UtcNow, stage, mode, generation, id, detail));
    // Only controlled key identities reach diagnostics; anything else is dropped.
    private static string? KeyDetail(string? key)
    {
        if (key == null || key.Length > 24)
            return null;
        foreach (var c in key)
            if (!((c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')))
                return null;
        return key;
    }
    private void Publish() => remote.PublishHostHealth(new(mode.ToString(), generation, active, pendingEvaluations, deferred.Count, hardwareVideo, videoPending));
    private void Advance(HostMode next, string? url)
    {
        if (providerUrl != null && providerUrl != url && retiredUrls.Add(providerUrl))
        {
            retiredOrder.Enqueue(providerUrl);
            while (retiredOrder.Count > 32)
                retiredUrls.Remove(retiredOrder.Dequeue());
        }
        generation++;
        foreach (var ticket in deferred)
            ticket.Dispose();
        deferred.Clear();
        bannerTimer = null;
        bannerRevision++;
        pendingEvaluations = 0;
        videoPending = false;
        mode = next;
        providerUrl = url;
        Publish();
    }
    private void Evaluate(string script, Action<string?>? complete = null)
    {
        var captured = generation;
        var id = ++operation;
        if (complete != null)
            pendingEvaluations++;
        Trace(HostStage.EvaluateStart, id);
        Publish();
        try
        {
            if (complete == null)
            {
                // Tizen.NUI keeps only the latest result callback delegate and
                // marshals it to a raw native function pointer. Under repeated
                // input that boundary has aborted the process, so evaluations
                // that need no result use the callback-free overload.
                surface.Evaluate(script);
            }
            else
            {
                surface.Evaluate(script, result =>
                {
                    if (disposed || captured != generation)
                        return;
                    pendingEvaluations = Math.Max(0, pendingEvaluations - 1);
                    Trace(HostStage.EvaluateComplete, id);
                    complete(result);
                    Publish();
                });
            }
            // Reaching this point means the native call returned without aborting;
            // a missing marker localizes the fault inside it.
            Trace(HostStage.EvaluateDispatched, id);
            Publish();
        }
        catch
        {
            if (complete != null)
                pendingEvaluations = Math.Max(0, pendingEvaluations - 1);
            Trace(HostStage.EvaluateFailed, id);
            Publish();
            throw;
        }
    }
    private IDisposable? Later(int milliseconds, Action action)
    {
        IDisposable? ticket = null;
        var captured = generation;
        try
        {
            ticket = scheduler.Schedule(TimeSpan.FromMilliseconds(milliseconds), () =>
            {
                if (ticket != null)
                    deferred.Remove(ticket);
                if (disposed || captured != generation)
                    return;
                action();
                Publish();
            });
            deferred.Add(ticket);
            Publish();
            return ticket;
        }
        catch { Trace(HostStage.DeferredFailed); return null; }
    }
    // Focus diagnostics arrive through the WebView's registered JS message
    // channel, never through a per-evaluation result callback.
    public void ReportFocus(string value)
    {
        if (!disposed)
            remote.ReportNativeInput(value);
    }
    public void Initialize()
    {
        surface.Load(AppUrl);
        chrome.HideBanner();
        surface.FocusApp();
    }
    public void HandleKey(string key, int code, bool down)
    {
        if (disposed || !active)
            return;
        if (key == "Enter")
        {
            if (!okPress.Accept(down))
                return;
        }
        else if (!down)
        {
            if (key.StartsWith("Arrow"))
                cursorMotion.Reset();
            return;
        }
        if (ProviderMode)
            NativeCommand(new RemoteCommand { Type = "key", Key = key }, true);
        else
            DispatchKey(key, code);
    }
    private void DispatchKey(string key, int code)
    {
        var sequence = remote.RecordKeyReceived();
        Trace(HostStage.FocusStart, sequence, KeyDetail(key));
        surface.FocusApp();
        Trace(HostStage.FocusReady, sequence, KeyDetail(key));
        // The dispatch is first and unconditional; the focus report is
        // best-effort and must never affect navigation.
        Evaluate("(()=>{(document.activeElement||document).dispatchEvent(new KeyboardEvent('keydown'," + JsonSerializer.Serialize(new
        {
            key,
            keyCode = code,
            bubbles = true,
            cancelable = true
        }) + "));try{const e=document.activeElement;const s=getComputedStyle(e);window.cinesphereDirect.postMessage(JSON.stringify({key:" + JsonSerializer.Serialize(key) + ",active:e.dataset.focus,hasFocus:document.hasFocus(),matches:e.matches(':focus'),outline:s.outline,rect:e.getBoundingClientRect().toJSON()}))}catch(_){}})()");
        remote.RecordKeyAcknowledged(sequence);
    }
    private bool ObsoletePage(string url) => url == AppUrl || url == ReturnUrl || url == "about:blank" || (retiredUrls.Contains(url) && url != providerUrl);
    public void PageLoaded(string url)
    {
        if (disposed || !active || !ProviderMode || Suspended || ObsoletePage(url))
            return;
        Trace(HostStage.PageLoaded);
        mode = HostMode.ProviderActive;
        InspectProvider();
        videoPending = true;
        MovePointerInPage();
        Publish();
    }
    public void PageError(string url, string message)
    {
        if (disposed || !active || !ProviderMode || Suspended || ObsoletePage(url))
            return;
        Trace(HostStage.PageError);
        ShowProviderError(message + " · Back returns");
        remote.ReportProviderPage(message);
    }
    private void InspectProvider()
    {
        if (!ProviderMode || Suspended)
            return;
        Evaluate("JSON.stringify({title:document.title,text:(document.body?document.body.innerText:'').slice(0,180),width:innerWidth,height:innerHeight,frames:frames.length,video:(()=>{const v=document.querySelector('video');return v?{paused:v.paused,time:v.currentTime,ready:v.readyState,error:v.error?{code:v.error.code,message:v.error.message}:null}:null})()})", result => remote.ReportProviderPage(result ?? "No page result"));
    }
    public void Drain()
    {
        if (disposed)
            return;
        remote.RecordNativeTick();
        if (!active)
            return;
        if (ProviderMode && chrome.PointerOpacity != (cursorIdle.Visible ? 1 : 0))
            chrome.SetPointerOpacity(cursorIdle.Visible ? 1 : 0);
        if (videoPending)
        {
            videoPending = false;
            if (ProviderMode && !Suspended && !hardwareVideo)
            {
                try
                {
                    surface.EnableHardwareVideo();
                    hardwareVideo = true;
                    remote.ReportNativeInput("Hardware video output enabled");
                    if (providerUrl != null)
                        surface.Load(providerUrl);
                }
                catch (Exception ex)
                {
                    var message = "Video output unavailable: " + ex.GetType().Name + " · Back returns";
                    ShowProviderError(message);
                    remote.ReportNativeInput(message);
                }
            }
        }
        if (remote.TryDequeueExit())
        {
            chrome.Exit();
            return;
        }
        if (remote.TryDequeueProviderLaunch(out var launch) && !remote.IsLaunchCancelled(launch.LaunchId))
            OpenProvider(launch.Url);
        for (int count = 0; count < 8 && remote.TryDequeueNative(out var command); count++)
            NativeCommand(command);
        Publish();
    }
    public void OpenProvider(string url)
    {
        if (disposed || !active || !CursorPolicy.Allowed(url))
            return;
        Advance(HostMode.ProviderLoading, url);
        Trace(HostStage.ProviderOpen);
        surface.Evaluate("document.querySelectorAll('video').forEach(v=>v.pause());window.dispatchEvent(new Event('direct-provider-opening'));");
        cursorMotion.Reset();
        surface.Resize();
        surface.Show();
        chrome.HideBanner();
        chrome.ShowPointer(true);
        WakePointer();
        x = chrome.Width / 2;
        y = chrome.Height / 2;
        PlacePointer();
        remote.UpdateProviderState(new Uri(url).Host.Contains("vidsrc") ? "VidSrc player" : "Cinezo player");
        surface.Load(url);
    }
    public void ReturnToApp()
    {
        if (disposed)
            return;
        Advance(HostMode.App, null);
        Trace(HostStage.ReturnToApp);
        surface.Load("about:blank");
        chrome.ShowPointer(false);
        chrome.HideBanner();
        okPress.Reset();
        cursorMotion.Reset();
        remote.SetAppMode();
        surface.Show();
        surface.FocusApp();
        surface.Resize();
        surface.Load(ReturnUrl);
    }
    private void WakePointer()
    {
        cursorIdle.Touch();
        chrome.SetPointerOpacity(1);
    }
    public void ShowProviderError(string message)
    {
        if (disposed)
            return;
        Trace(HostStage.BannerShown);
        if (bannerTimer != null)
        {
            deferred.Remove(bannerTimer);
            bannerTimer.Dispose();
        }
        var revision = ++bannerRevision;
        chrome.ShowBanner(message);
        bannerTimer = Later(6000, () =>
        {
            if (revision != bannerRevision)
                return;
            bannerTimer = null;
            if (ProviderMode)
                chrome.HideBanner();
        });
    }
    private void PlacePointer()
    {
        (x, y) = CursorPolicy.Clamp(x, y, chrome.Width, chrome.Height, 0);
        chrome.PlacePointer(x, y);
        MovePointerInPage();
    }
    private void MovePointerInPage()
    {
        if (!ProviderMode || Suspended)
            return;
        var coordinates = JsonSerializer.Serialize(new object[] { x, y, chrome.Width, chrome.Height, "move" });
        surface.Evaluate(clickScript + ".apply(null," + coordinates + ")");
    }
    public void NativeCommand(RemoteCommand command, bool physicalKey = false)
    {
        if (disposed || !active || !ProviderMode)
            return;
        Trace(HostStage.ProviderInput, 0, KeyDetail(command.Type == "key" ? command.Key : null));
        WakePointer();
        if (!physicalKey || command.Type != "key" || command.Key?.StartsWith("Arrow") != true)
            cursorMotion.Reset();
        if (command.Type == "key")
        {
            switch (command.Key)
            {
                case "Escape":
                    ReturnToApp();
                    return;
                case "ArrowLeft":
                case "ArrowRight":
                case "ArrowUp":
                case "ArrowDown":
                    var delta = cursorMotion.Step(command.Key);
                    x += delta.X;
                    y += delta.Y;
                    break;
                case "Enter":
                    Tap();
                    break;
                case "MediaPlay":
                case "MediaPlayPause":
                    if (providerUrl != null)
                    {
                        var url = providerUrl;
                        Advance(HostMode.ProviderLoading, url);
                        surface.Load(url);
                    }
                    break;
            }
        }
        else if (command.Type == "pointer")
        {
            x += (int)Math.Clamp(command.Dx, -200, 200);
            y += (int)Math.Clamp(command.Dy, -200, 200);
        }
        else if (command.Type == "click")
            Tap();
        PlacePointer();
        Publish();
    }
    private void Tap()
    {
        if (Suspended)
        {
            ShowProviderError("Playback stopped while hidden · Play reloads · Back returns");
            return;
        }
        var arguments = JsonSerializer.Serialize(new object[] { x, y, chrome.Width, chrome.Height });
        Evaluate(clickScript + ".apply(null," + arguments + ")", result =>
        {
            if (!ProviderMode)
                return;
            remote.ReportNativeInput(result ?? "No control response");
            if (result?.Contains("Cross-origin frame") == true)
                ShowProviderError(result);
            PlacePointer();
        });
        Later(500, InspectProvider);
    }
    public void Pause()
    {
        if (disposed)
            return;
        active = false;
        Advance(ProviderMode ? HostMode.ProviderSuspended : HostMode.App, providerUrl);
        Trace(HostStage.Pause);
        okPress.Reset();
        cursorMotion.Reset();
        remote.SetActive(false);
        surface.Evaluate("document.querySelectorAll('video').forEach(v=>v.pause());window.dispatchEvent(new Event('direct-suspend'));");
        if (ProviderMode)
        {
            surface.Load("about:blank");
            mode = HostMode.ProviderSuspended;
        }
        Publish();
    }
    public void Resume()
    {
        if (disposed)
            return;
        Trace(HostStage.Resume);
        active = true;
        remote.SetActive(true);
        if (ProviderMode)
            ReturnToApp();
        else
            Advance(HostMode.App, null);
        Publish();
    }
    public void Dispose()
    {
        if (disposed)
            return;
        Trace(HostStage.Terminate);
        disposed = true;
        generation++;
        pendingEvaluations = 0;
        videoPending = false;
        active = false;
        foreach (var ticket in deferred)
            ticket.Dispose();
        deferred.Clear();
        Publish();
    }
}
