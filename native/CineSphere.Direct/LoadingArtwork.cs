using System;
using Path = System.IO.Path;
using Tizen.Applications;
using Tizen.NUI;
using Tizen.NUI.BaseComponents;

namespace CineSphere.Direct;

// A decorative layer only: image loading never delays the provider or loader.
internal sealed class LoadingArtwork : IDisposable
{
    public View View { get; } = new View { Sensitive = false, Focusable = false };
    private readonly ImageView shade;
    private ImageView? image;
    private string? currentUrl;
    private int width, height;

    public LoadingArtwork()
    {
        shade = new ImageView(Path.Combine(Application.Current.DirectoryInfo.Resource, "loading-shade.svg"))
        { Sensitive = false, Focusable = false };
        View.Add(shade);
    }
    public void Resize(int w, int h)
    {
        width = w; height = h;
        View.Size2D = new Size2D(w, h);
        shade.Size2D = new Size2D(w, h);
        if (image != null) image.Size2D = new Size2D(w, h);
    }
    public void Set(string? url)
    {
        if (currentUrl == url) return;
        currentUrl = url;
        // Replace the view to prevent a previous title's texture flashing while
        // the next image loads. Disposed views cannot update this new layer.
        if (image != null) { View.Remove(image); image.Dispose(); image = null; }
        if (string.IsNullOrEmpty(url)) return;
        var next = new ImageView
        {
            Size2D = new Size2D(width, height), Opacity = 0,
            Sensitive = false, Focusable = false
        };
        image = next;
        next.ResourceReady += (_, _) =>
        {
            if (image == next && next.LoadingStatus == ImageView.LoadingStatusType.Ready) next.Opacity = .6f;
        };
        using var map = new PropertyMap();
        map.Insert("url", new PropertyValue(url));
        map.Insert("fittingMode", new PropertyValue((int)FittingModeType.ScaleToFill));
        map.Insert("desiredWidth", new PropertyValue(width));
        map.Insert("desiredHeight", new PropertyValue(height));
        next.Image = map;
        View.Add(next);
        shade.RaiseToTop();
    }
    public void Dispose()
    {
        Set(null);
        View.Remove(shade); shade.Dispose(); View.Dispose();
    }
}
