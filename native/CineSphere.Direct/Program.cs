using System;
using System.Collections.Generic;
using System.IO;
using Path = System.IO.Path;
using System.Text.Json;
using CineSphere.Cursor;
using Tizen.Applications;
using Tizen.NUI;
using Tizen.NUI.BaseComponents;
using Timer = Tizen.NUI.Timer;

namespace CineSphere.Cursor { internal static class DiagLog { public static void Add(string value) => Console.Error.WriteLine(value); } }
namespace CineSphere.Direct
{
    internal sealed class DirectApp : NUIApplication
    {
        private Window window = null!;
        private WebView app = null!, provider = null!;
        private View pointer = null!;
        private TextLabel banner = null!;
        private RemoteServer? server;
        private CrashJournal? journal;
        private Timer? pump;
        private bool providerMode, providerSuspended, videoOutputPending, hardwareVideoOutput;
        private string? providerUrl;
        private int x, y;
        private string clickScript = "";
        private readonly PressLatch okPress = new();
        private readonly CursorIdle cursorIdle = new();
        private readonly CursorMotion cursorMotion = new();
        private const int BannerHeight = 64;
        private static readonly Dictionary<string, (string Key, int Code)> Keys = new()
        {
            ["Left"] = ("ArrowLeft", 37),
            ["Right"] = ("ArrowRight", 39),
            ["Up"] = ("ArrowUp", 38),
            ["Down"] = ("ArrowDown", 40),
            ["Return"] = ("Enter", 13),
            ["KP_Enter"] = ("Enter", 13),
            ["Enter"] = ("Enter", 13),
            ["XF86Back"] = ("Escape", 10009),
            ["Escape"] = ("Escape", 27),
            ["XF86AudioPlay"] = ("MediaPlay", 415),
            ["XF86AudioPause"] = ("MediaPause", 19),
            ["XF86AudioPlayPause"] = ("MediaPlayPause", 10252),
            ["XF86PlayBack"] = ("MediaPlayPause", 10252),
            ["XF86AudioRewind"] = ("MediaRewind", 412),
            ["XF86AudioForward"] = ("MediaFastForward", 417),
            ["XF86AudioNext"] = ("MediaFastForward", 417)
        };
        protected override void OnCreate()
        {
            base.OnCreate();
            window = GetDefaultWindow(); window.BackgroundColor = Color.Black;
            // The WebView needs native focus, but its DOM controls draw the focus rings.
            FocusManager.Instance.FocusIndicator = new View { Opacity = 0, Sensitive = false, Focusable = false };
            var size = window.WindowSize;
            banner = new TextLabel { Size2D = new Size2D(size.Width, BannerHeight), TextColor = Color.White, BackgroundColor = Color.Black, PointSize = 18, Sensitive = false };
            window.Add(banner);
            window.InterceptKeyEvent += (_, e) =>
            {
                if (!Keys.TryGetValue(e.Key.KeyPressedName, out var key)) return false;
                bool down = e.Key.State == Key.StateType.Down;
                if (key.Key == "Enter") { if (!okPress.Accept(down)) return true; } else if (!down) { if (key.Key.StartsWith("Arrow")) cursorMotion.Reset(); return true; }
                if (server == null) { if (key.Key == "Escape") Exit(); return true; }
                if (providerMode) NativeCommand(new RemoteCommand { Type = "key", Key = key.Key }, physicalKey: true);
                else DispatchKey(key.Key, key.Code);
                return true;
            };
            try
            {
                server = new RemoteServer(Path.Combine(DirectoryInfo.Resource, "app"), Path.Combine(DirectoryInfo.Resource, "phone"));
                journal = new CrashJournal(DirectoryInfo.Data, server.HealthSnapshot);
                server.Diagnostics = journal;
                AppDomain.CurrentDomain.UnhandledException += (_, e) =>
                {
                    var exception = e.ExceptionObject as Exception;
                    journal.Record("unhandled: " + (exception?.GetType().Name ?? "unknown") + " " + exception?.StackTrace);
                    try { journal.FlushAsync().Wait(250); } catch { }
                };
                AppDomain.CurrentDomain.ProcessExit += (_, _) => { journal.Record("process-exit"); journal.Dispose(); };
                _ = journal.FlushAsync();
                server.Start();
                clickScript = File.ReadAllText(Path.Combine(DirectoryInfo.Resource, "provider-input.js")).Trim().TrimEnd(';');
                app = new WebView { Size2D = new Size2D(size.Width, size.Height), Focusable = true }; window.Add(app);
                provider = app;
                ConfigureWebView(app);
                provider.PageLoadFinished += (_, _) => { InspectProvider(); if (providerMode && !providerSuspended) { videoOutputPending = true; MovePointerInPage(); } };
                provider.PageLoadError += (_, e) => { if (!providerMode || providerSuspended) return; var message = "Player load failed: " + e.PageLoadError.Code + " " + e.PageLoadError.Description; ShowProviderError(message + " · Back returns"); server?.ReportProviderPage(message); };
                pointer = new View { Size2D = new Size2D(20, 20), CornerRadius = 10, BackgroundColor = Color.White, Sensitive = false, Focusable = true }; window.Add(pointer); pointer.Hide();
                banner.SiblingOrder = 2; pointer.SiblingOrder = 3;
                app.LoadUrl("http://127.0.0.1:9376/app/index.html"); banner.Hide(); FocusApp();
                pump = new Timer(32); pump.Tick += (_, _) => { Drain(); return true; }; pump.Start();
            }
            catch (Exception ex)
            {
                server?.Dispose(); server = null;
                app?.Hide(); provider?.Hide(); banner.SiblingOrder = 100;
                banner.Show(); banner.Text = "Direct remote could not start: " + ex.GetType().Name + " · Back exits";
            }
        }
        private static void ConfigureWebView(WebView view)
        {
            view.EnableJavaScript = true; view.MouseEventsEnabled = true;
            if (view.Settings != null)
            {
                view.Settings.JavaScriptEnabled = true;
                // Programmatic DOM focus must not open the platform keyboard.
                // Keep deliberate keyboard use available; phone input also works.
                view.Settings.KeypadWithoutUserActionUsed = false;
                view.Settings.AutomaticImageLoadingAllowed = true;
                view.Settings.AutoFittingEnabled = false;
                view.Settings.PrivateBrowsingEnabled = false;
            }
        }
        private void InspectProvider()
        {
            if (!providerMode || providerSuspended) return;
            provider.EvaluateJavaScript("JSON.stringify({title:document.title,text:(document.body?document.body.innerText:'').slice(0,180),width:innerWidth,height:innerHeight,frames:frames.length,video:(()=>{const v=document.querySelector('video');return v?{paused:v.paused,time:v.currentTime,ready:v.readyState,error:v.error?{code:v.error.code,message:v.error.message}:null}:null})()})", result => server?.ReportProviderPage(result ?? "No page result"));
        }
        private void FocusApp()
        {
            FocusManager.Instance.SetCurrentFocusView(app);
            app.KeyInputFocus = true;
        }
        private void DispatchKey(string key, int code)
        {
            var sequence = server?.RecordKeyReceived() ?? 0;
            journal?.Record("key " + sequence + " " + key + ": focus-start");
            FocusApp();
            journal?.Record("key " + sequence + ": evaluate-start");
            app.EvaluateJavaScript("(()=>{(document.activeElement||document).dispatchEvent(new KeyboardEvent('keydown'," + JsonSerializer.Serialize(new { key, keyCode = code, bubbles = true, cancelable = true }) + "));const e=document.activeElement;const s=getComputedStyle(e);return JSON.stringify({key:" + JsonSerializer.Serialize(key) + ",active:e.dataset.focus,hasFocus:document.hasFocus(),matches:e.matches(':focus'),outline:s.outline,rect:e.getBoundingClientRect().toJSON()})})()", result =>
            {
                server?.RecordKeyAcknowledged(sequence);
                journal?.Record("key " + sequence + ": evaluate-complete");
                server?.ReportNativeInput(result ?? "");
            });
        }
        private void Drain()
        {
            if (server == null) return;
            server.RecordNativeTick();
            if (providerMode && pointer.Opacity != (cursorIdle.Visible ? 1 : 0)) pointer.Opacity = cursorIdle.Visible ? 1 : 0;
            if (videoOutputPending)
            {
                videoOutputPending = false;
                if (providerMode && !providerSuspended && !hardwareVideoOutput)
                {
                    try
                    {
                        provider.VideoHoleEnabled = true;
                        hardwareVideoOutput = true;
                        server.ReportNativeInput("Hardware video output enabled");
                        if (providerUrl != null) provider.LoadUrl(providerUrl);
                    }
                    catch (Exception ex) { ShowProviderError("Video output unavailable: " + ex.GetType().Name + " · Back returns"); server.ReportNativeInput(banner.Text); }
                }
            }
            if (server.TryDequeueExit()) { Exit(); return; }
            while (server.TryDequeueProviderLaunch(out var url)) OpenProvider(url);
            while (server.TryDequeueNative(out var command)) NativeCommand(command);
        }
        private void OpenProvider(string url)
        {
            if (!CursorPolicy.Allowed(url)) return;
            journal?.Record("provider-open");
            app.EvaluateJavaScript("document.querySelectorAll('video').forEach(v=>v.pause());window.dispatchEvent(new Event('direct-provider-opening'));");
            providerMode = true; providerSuspended = false; providerUrl = url; cursorMotion.Reset();
            provider.Position2D = new Position2D(0, 0); provider.Size2D = new Size2D(window.WindowSize.Width, window.WindowSize.Height);
            provider.Show(); banner.Hide(); pointer.Show(); WakePointer();
            x = window.WindowSize.Width / 2; y = window.WindowSize.Height / 2; PlacePointer();
            server!.UpdateProviderState(new Uri(url).Host.Contains("vidsrc") ? "VidSrc player" : "Cinezo player");
            provider.LoadUrl(url);
        }
        private void ReturnToApp()
        {
            journal?.Record("return-to-app");
            provider.LoadUrl("about:blank"); pointer.Hide(); banner.Hide();
            providerMode = false; providerUrl = null; okPress.Reset(); cursorMotion.Reset(); server!.SetAppMode(); app.Show(); FocusApp();
            app.Position2D = new Position2D(0, 0); app.Size2D = new Size2D(window.WindowSize.Width, window.WindowSize.Height);
            app.LoadUrl("http://127.0.0.1:9376/app/index.html?playerReturn=1");
        }
        private void WakePointer()
        {
            cursorIdle.Touch();
            pointer.Opacity = 1;
        }
        private void ShowProviderError(string message)
        {
            banner.Text = message;
            banner.Show();
            NuiLater.Once(6000, () => { if (providerMode) banner.Hide(); });
        }
        private void PlacePointer()
        {
            (x, y) = CursorPolicy.Clamp(x, y, window.WindowSize.Width, window.WindowSize.Height, 0);
            pointer.Position2D = new Position2D(x - 10, y - 10);
            FocusManager.Instance.SetCurrentFocusView(pointer); pointer.KeyInputFocus = true;
            MovePointerInPage();
        }
        private void MovePointerInPage()
        {
            if (!providerMode || providerSuspended) return;
            var coordinates = JsonSerializer.Serialize(new object[] { x, y, window.WindowSize.Width, window.WindowSize.Height, "move" });
            provider.EvaluateJavaScript(clickScript + ".apply(null," + coordinates + ")");
        }
        private void NativeCommand(RemoteCommand command, bool physicalKey = false)
        {
            if (!providerMode) return;
            WakePointer();
            if (!physicalKey || command.Type != "key" || command.Key?.StartsWith("Arrow") != true) cursorMotion.Reset();
            if (command.Type == "key")
            {
                switch (command.Key)
                {
                    case "Escape": ReturnToApp(); return;
                    case "ArrowLeft": case "ArrowRight": case "ArrowUp": case "ArrowDown":
                        var delta = cursorMotion.Step(command.Key);
                        x += delta.X; y += delta.Y; break;
                    case "Enter": Tap(); break;
                    case "MediaPlay": case "MediaPlayPause": if (providerUrl != null) { providerSuspended = false; provider.LoadUrl(providerUrl); } break;
                }
            }
            else if (command.Type == "pointer") { x += (int)Math.Clamp(command.Dx, -200, 200); y += (int)Math.Clamp(command.Dy, -200, 200); }
            else if (command.Type == "click") Tap();
            PlacePointer();
        }
        private void Tap()
        {
            if (providerSuspended) { ShowProviderError("Playback stopped while hidden · Play reloads · Back returns"); return; }
            var arguments = JsonSerializer.Serialize(new object[] { x, y, window.WindowSize.Width, window.WindowSize.Height });
            provider.EvaluateJavaScript(clickScript + ".apply(null," + arguments + ")", result =>
            {
                if (!providerMode) return;
                server?.ReportNativeInput(result ?? "No control response");
                if (result?.Contains("Cross-origin frame") == true) ShowProviderError(result);
                PlacePointer();
            });
            NuiLater.Once(500, InspectProvider);
        }
        protected override void OnAppControlReceived(AppControlReceivedEventArgs e)
        {
            base.OnAppControlReceived(e);
            if (providerMode) ReturnToApp();
        }
        protected override void OnPause()
        {
            journal?.Record("pause");
            base.OnPause(); okPress.Reset(); cursorMotion.Reset(); server?.SetActive(false);
            app?.EvaluateJavaScript("document.querySelectorAll('video').forEach(v=>v.pause());window.dispatchEvent(new Event('direct-suspend'));");
            if (providerMode) provider?.LoadUrl("about:blank"); providerSuspended = true;
        }
        protected override void OnResume() { journal?.Record("resume"); base.OnResume(); server?.SetActive(true); if (providerMode) ReturnToApp(); }
        protected override void OnTerminate() { journal?.Record("terminate"); journal?.Dispose(); pump?.Stop(); pump?.Dispose(); server?.Dispose(); base.OnTerminate(); }
        private static void Main(string[] args) => new DirectApp().Run(args);
    }
}
