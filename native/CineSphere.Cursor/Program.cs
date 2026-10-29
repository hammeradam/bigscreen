using System;
using Tizen.Applications;
using Tizen.NUI;
using Tizen.NUI.BaseComponents;

namespace CineSphere.Cursor;

internal static class DiagLog { public static void Add(string text) => Console.Error.WriteLine(text); }

internal sealed class CursorApp : NUIApplication
{
    private Window window;
    private WebView web;
    private View pointer;
    private TextLabel status;
    private ReceivedAppControl request;
    private string currentUrl;
    private bool suspended;
    private readonly PressLatch okPress = new PressLatch();
    private int x, y;
    private const int BarHeight = 64;

    protected override void OnCreate()
    {
        base.OnCreate();
        window = GetDefaultWindow();
        window.BackgroundColor = Color.Black;
        var size = window.WindowSize;
        status = new TextLabel { Position2D = new Position2D(12, 0), Size2D = new Size2D(size.Width - 24, BarHeight), TextColor = Color.White, PointSize = 18, Sensitive = false };
        window.Add(status);
        pointer = new View { Size2D = new Size2D(20, 20), BackgroundColor = Color.White, CornerRadius = 10, Sensitive = false, Focusable = true };
        window.Add(pointer);
        x = size.Width / 2; y = size.Height / 2;
        PlacePointer();
        window.InterceptKeyEvent += (sender, e) => {
            if (!CursorPolicy.OwnsKey(e.Key.KeyPressedName)) return false;
            HandleKey(sender, e);
            return true;
        };
        try
        {
            web = new WebView { Position2D = new Position2D(0, BarHeight), Size2D = new Size2D(size.Width, size.Height - BarHeight) };
            window.Add(web);
            status.SiblingOrder = 1;
            pointer.SiblingOrder = 2;

        }
        catch (Exception ex) { ShowStatus("Web engine unavailable: " + ex.GetType().Name + " · Back returns"); return; }
        ShowStatus("Open a title from CineSphere · Arrows move · OK clicks · Back returns");
    }

    protected override void OnAppControlReceived(AppControlReceivedEventArgs e)
    {
        base.OnAppControlReceived(e);
        request = e.ReceivedAppControl;
        if (!CursorPolicy.Allowed(request.Uri)) { currentUrl = null; web?.LoadUrl("about:blank"); ShowStatus("Unsupported player address · Back returns"); return; }
        if (web == null) { ShowStatus("Web engine unavailable on this TV · Back returns"); return; }
        currentUrl = request.Uri;
        suspended = false;
        web.LoadUrl(currentUrl);
        ShowStatus("Arrows move · OK clicks · Play reloads · Back returns");
    }

    private void ShowStatus(string text) { status.Text = text; DiagLog.Add(text); }
    private void PlacePointer()
    {
        var size = window.WindowSize;
        (x, y) = CursorPolicy.Clamp(x, y, size.Width, size.Height, BarHeight);
        pointer.Position2D = new Position2D(x - 10, y - 10);
        // Keep keyboard focus on an app actor even after a native tap focuses page content.
        FocusManager.Instance.SetCurrentFocusView(pointer);
        pointer.KeyInputFocus = true;
    }

    private void HandleKey(object sender, Window.KeyEventArgs e)
    {
        var key = e.Key.KeyPressedName;
        if (key == "Return" || key == "KP_Enter" || key == "Enter")
        {
            if (!okPress.Accept(e.Key.State == Key.StateType.Down)) return;
        }
        else if (e.Key.State != Key.StateType.Down) return;
        switch (key)
        {
            case "Left": x -= 24; break;
            case "Right": x += 24; break;
            case "Up": y -= 24; break;
            case "Down": y += 24; break;
            case "Return":
            case "KP_Enter":
            case "Enter":
                if (web == null) break;
                if (suspended) { ShowStatus("Playback stopped · Play reloads · Back returns"); break; }
                if (!NuiNativeTouch.Click(window, x, y)) ShowStatus("Cursor input unavailable: " + NuiNativeTouch.LastResult + " · Back returns");
                else { ShowStatus("Tap sent · Arrows move · OK clicks · Back returns"); NuiLater.Once(120, PlacePointer); }
                break;
            case "XF86AudioPlay":
            case "XF86AudioPlayPause":
            case "XF86PlayBack":
                if (currentUrl != null && web != null) { suspended = false; web.LoadUrl(currentUrl); ShowStatus("Reloading · Back returns"); }
                break;
            case "XF86Back":
            case "Escape":
                web?.LoadUrl("about:blank");
                try { request?.ReplyToLaunchRequest(new AppControl(), AppControlReplyResult.Succeeded); } catch (Exception ex) { DiagLog.Add(ex.Message); }
                Exit(); return;
        }
        PlacePointer();
    }

    protected override void OnPause()
    {
        base.OnPause();
        okPress.Reset();
        suspended = true;
        web?.LoadUrl("about:blank");
        if (status != null) ShowStatus("Playback stopped while hidden · Play reloads · Back returns");
    }

    private static void Main(string[] args) => new CursorApp().Run(args);
}
