using System;
using System.Text.RegularExpressions;
namespace CineSphere.Cursor;
public static class CursorPolicy
{
    public static bool OwnsKey(string key) => key is "Left" or "Right" or "Up" or "Down" or "Return" or "KP_Enter" or "Enter" or "XF86Back" or "Escape" or "XF86AudioPlay" or "XF86AudioPlayPause" or "XF86PlayBack";
    public static bool Allowed(string value) => Uri.TryCreate(value, UriKind.Absolute, out var uri) &&
        uri.Scheme == "https" && uri.IsDefaultPort && string.IsNullOrEmpty(uri.UserInfo) &&
        ((uri.Host == "vidsrc.buzz" && Regex.IsMatch(uri.AbsolutePath, @"^/embed/(movie/[1-9]\d*|tv/[1-9]\d*/[1-9]\d*/[1-9]\d*)$")) ||
         (uri.Host == "www.cinezo.st" && Regex.IsMatch(uri.AbsolutePath, @"^/watch/(movie/[1-9]\d*|tv/[1-9]\d*/season/[1-9]\d*/episode/[1-9]\d*)$")));

    public static (int X, int Y) Clamp(int x, int y, int width, int height, int bar) =>
        (Math.Clamp(x, 10, Math.Max(10, width - 10)), Math.Clamp(y, bar + 10, Math.Max(bar + 10, height - 10)));
}

public sealed class PressLatch
{
    private bool held;
    public bool Accept(bool down)
    {
        if (!down) { held = false; return false; }
        if (held) return false;
        held = true;
        return true;
    }
    public void Reset() => held = false;
}
