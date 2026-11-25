using System;
using System.Collections.Generic;
using System.IO;
using CineSphere.Direct.Catalog;
using CineSphere.Direct.Host;
using CineSphere.Direct.Remote;
using Tizen.Applications;
using Tizen.NUI;
using Tizen.NUI.BaseComponents;
using Path = System.IO.Path;
using Timer = Tizen.NUI.Timer;

namespace CineSphere.Direct;

internal sealed class DirectApp : NUIApplication
{
    private Window window = null!;
    private WebView web = null!;
    private TextLabel banner = null!;
    private View cover = null!;
    private TextLabel coverLabel = null!;
    private MorphingVideoLoader? coverLoader;
    private LoadingArtwork? coverArtwork;
    private RemoteServer? server;
    private CrashJournal? journal;
    private HostController? host;
    private NuiScheduler? scheduler;
    private Timer? pump;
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
        window = GetDefaultWindow();
        window.BackgroundColor = Color.Black;
        FocusManager.Instance.FocusIndicator = new View { Opacity = 0, Sensitive = false, Focusable = false };
        var size = window.WindowSize;
        banner = new TextLabel { Size2D = new Size2D(size.Width, 64), TextColor = Color.White, BackgroundColor = Color.Black, PointSize = 18, Sensitive = false };
        window.Add(banner);
        // Native provider cover: shown before the provider page loads so its
        // first paint can never reach the viewer, and above the WebView so it
        // also covers the hardware video hole until the app takes over.
        coverLabel = new TextLabel { Text = "Loading video…", TextColor = Color.White, PointSize = 28, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, Size2D = new Size2D(size.Width, size.Height) };
        cover = new View { Size2D = new Size2D(size.Width, size.Height), BackgroundColor = Color.Black, Sensitive = false, Focusable = false };
        coverArtwork = new LoadingArtwork();
        coverArtwork.Resize(size.Width, size.Height);
        cover.Add(coverArtwork.View);
        cover.Add(coverLabel);
        coverLabel.Position2D = new Position2D(0, 30);
        coverLoader = new MorphingVideoLoader();
        coverLoader.Place(size.Width, size.Height);
        cover.Add(coverLoader.View);
        window.Add(cover);
        cover.SiblingOrder = 1;
        cover.Hide();
        window.InterceptKeyEvent += (_, e) =>
        {
            if (!Keys.TryGetValue(e.Key.KeyPressedName, out var key))
                return false;
            if (host == null)
            {
                if (key.Key == "Escape")
                    Exit();
                return true;
            }
            host.HandleKey(key.Key, key.Code, e.Key.State == Key.StateType.Down);
            return true;
        };
        try
        {
            server = new RemoteServer(Path.Combine(DirectoryInfo.Resource, "app"), Path.Combine(DirectoryInfo.Resource, "phone"), catalog: new TmdbCatalog(), store: new JsonPhoneSessionStore(DirectoryInfo.Data), device: new NetworkDeviceControls(DirectoryInfo.Data), progressDirectory: DirectoryInfo.Data);
            journal = new CrashJournal(DirectoryInfo.Data, server.HealthSnapshot);
            server.Diagnostics = journal;
            AppDomain.CurrentDomain.UnhandledException += (_, e) =>
            {
                var exception = e.ExceptionObject as Exception;
                var text = exception?.ToString() ?? "unknown";
                journal.Record("unhandled: " + (text.Length > 1800 ? text.Substring(0, 1800) : text));
                try
                {
                    journal.FlushAsync().Wait(250);
                }
                catch { }
            };
            AppDomain.CurrentDomain.ProcessExit += (_, _) => { journal.Record("process-exit"); journal.Dispose(); };
            _ = journal.FlushAsync();
            server.Start();
            var clickScript = File.ReadAllText(Path.Combine(DirectoryInfo.Resource, "provider-input.js")).Trim().TrimEnd(';');
            web = new WebView { Size2D = new Size2D(size.Width, size.Height), Focusable = true };
            window.Add(web);
            ConfigureWebView(web);
            var pointer = new View { Size2D = new Size2D(20, 20), CornerRadius = 10, BackgroundColor = Color.White, Sensitive = false, Focusable = true };
            window.Add(pointer);
            pointer.Hide();
            banner.SiblingOrder = 2;
            pointer.SiblingOrder = 3;
            var adapter = new SurfaceAdapter(window, web, pointer, banner, cover, coverLabel, coverLoader, coverArtwork, Exit, message => host?.ReportMessage(message));
            scheduler = new NuiScheduler(ex => journal.Record("scheduler-error:" + ex.GetType().Name));
            host = new HostController(adapter, adapter, server, scheduler, clickScript, journal.Record, streamRelay: server.StreamRelay, vidyRelay: server.VidyRelay, playbackDiagnostics: journal.RecordPlayback);
            web.PageLoadFinished += (_, e) => host?.PageLoaded(e.PageUrl);
            web.PageLoadError += (_, e) => host?.PageError(e.PageLoadError.Url, "Player load failed: " + e.PageLoadError.Code + " " + e.PageLoadError.Description);
            host.Initialize();
            pump = new Timer(32);
            pump.Tick += (_, _) => { scheduler.CollectCompleted(); host.Drain(); return true; };
            pump.Start();
        }
        catch (Exception ex)
        {
            pump?.Stop();
            pump?.Dispose();
            host?.Dispose();
            scheduler?.Dispose();
            host = null;
            server?.Dispose();
            server = null;
            web?.Hide();
            banner.SiblingOrder = 100;
            banner.Show();
            banner.Text = "Direct remote could not start: " + ex.GetType().Name + " · Back exits";
        }
    }
    private static void ConfigureWebView(WebView view)
    {
        view.EnableJavaScript = true;
        view.MouseEventsEnabled = true;
        if (view.Settings == null)
            return;
        view.Settings.JavaScriptEnabled = true;
        view.Settings.KeypadWithoutUserActionUsed = false;
        view.Settings.AutomaticImageLoadingAllowed = true;
        view.Settings.AutoFittingEnabled = false;
        view.Settings.PrivateBrowsingEnabled = false;
    }
    protected override void OnAppControlReceived(AppControlReceivedEventArgs e)
    {
        base.OnAppControlReceived(e);
        if (host != null && host.State.Mode != HostMode.App)
            host.ReturnToApp();
    }
    protected override void OnPause()
    {
        base.OnPause();
        coverLoader?.Suspend();
        host?.Pause();
    }
    protected override void OnResume()
    {
        base.OnResume();
        host?.Resume();
        coverLoader?.Resume();
    }
    protected override void OnTerminate()
    {
        journal?.Record("terminate");
        host?.Dispose();
        coverLoader?.Dispose();
        coverArtwork?.Dispose();
        scheduler?.Dispose();
        pump?.Stop();
        pump?.Dispose();
        server?.Dispose();
        journal?.Dispose();
        base.OnTerminate();
    }
    private static void Main(string[] args) => new DirectApp().Run(args);

    private sealed class SurfaceAdapter : IWebSurface, IHostChrome
    {
        private readonly Window window;
        private readonly WebView web;
        private readonly View pointer;
        private readonly TextLabel banner;
        private readonly View cover;
        private readonly TextLabel coverLabel;
        private readonly MorphingVideoLoader coverLoader;
        private readonly LoadingArtwork coverArtwork;
        private readonly Action exit;
        private readonly Action<string> onMessage;
        public SurfaceAdapter(Window window, WebView web, View pointer, TextLabel banner, View cover, TextLabel coverLabel, MorphingVideoLoader coverLoader, LoadingArtwork coverArtwork, Action exit, Action<string> onMessage)
        {
            this.window = window;
            this.web = web;
            this.pointer = pointer;
            this.banner = banner;
            this.cover = cover;
            this.coverLabel = coverLabel;
            this.coverLoader = coverLoader;
            this.coverArtwork = coverArtwork;
            this.exit = exit;
            this.onMessage = onMessage;
            // Registered once, before the first load. Tizen.NUI roots this
            // delegate in its handler map, so unlike the per-call evaluation
            // callback it cannot go stale while the engine invokes it.
            web.AddJavaScriptMessageHandler("cinesphereDirect", HandleMessage);
        }
        private void HandleMessage(string message) => onMessage(message);
        public int Width => window.WindowSize.Width;
        public int Height => window.WindowSize.Height;
        public float PointerOpacity => pointer.Opacity;
        public void Resize()
        {
            web.Position2D = new Position2D(0, 0);
            web.Size2D = new Size2D(Width, Height);
            cover.Position2D = new Position2D(0, 0);
            cover.Size2D = new Size2D(Width, Height);
            coverLabel.Size2D = new Size2D(Width, Height);
            coverLoader.Place(Width, Height);
            coverArtwork.Resize(Width, Height);
        }
        public void Show() => web.Show();
        public void FocusApp()
        {
            FocusManager.Instance.SetCurrentFocusView(web);
            web.KeyInputFocus = true;
        }
        public void Load(string url) => web.LoadUrl(url);
        public void EnableHardwareVideo() => web.VideoHoleEnabled = true;
        public void Evaluate(string script, Action<string?>? complete = null)
        {
            if (complete == null)
                web.EvaluateJavaScript(script);
            else
                web.EvaluateJavaScript(script, result => complete(result));
        }
        public void ShowPointer(bool visible)
        {
            if (visible)
                pointer.Show();
            else
                pointer.Hide();
        }
        public void SetPointerOpacity(float value) => pointer.Opacity = value;
        public void SetProviderCoverArtwork(string? url) => coverArtwork.Set(url);
        public void ShowProviderCover() { cover.RaiseToTop(); cover.Show(); coverLoader.Show(); }
        public void HideProviderCover() { coverLoader.Hide(); cover.Hide(); }
        public void PlacePointer(int x, int y)
        {
            pointer.Position2D = new Position2D(x - 10, y - 10);
            FocusManager.Instance.SetCurrentFocusView(pointer);
            pointer.KeyInputFocus = true;
        }
        public void ShowBanner(string message)
        {
            banner.Text = message;
            banner.Show();
        }
        public void HideBanner() => banner.Hide();
        public void Exit() => exit();
    }
}
