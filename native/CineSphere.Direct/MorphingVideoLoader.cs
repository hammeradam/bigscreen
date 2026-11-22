using System;
using System.Diagnostics;
using CineSphere.Direct.Host;
using Tizen.NUI;
using Tizen.NUI.BaseComponents.VectorGraphics;
using Timer = Tizen.NUI.Timer;

namespace CineSphere.Direct;

internal sealed class MorphingVideoLoader : IDisposable
{
    public CanvasView View { get; } = new CanvasView(new Size2D(64, 64)) { Size2D = new Size2D(88, 88), Sensitive = false, Focusable = false };
    private readonly Shape outline = new Shape { FillColor = Color.White, StrokeColor = Color.Transparent, StrokeWidth = 0 };
    private readonly Timer timer = new Timer(32);
    private readonly Stopwatch clock = new Stopwatch();
    private bool visible;
    private readonly float[] coordinates = new float[LoadingShape.CoordinateCount];
    public MorphingVideoLoader()
    {
        View.AddDrawable(outline);
        timer.Tick += (_, _) => { Draw(); return true; };
        Draw();
    }
    public void Place(int width, int height) => View.Position2D = new Position2D((width - 88) / 2, height / 2 - 100);
    public void Show() { visible = true; clock.Restart(); Draw(); timer.Start(); }
    public void Hide() { visible = false; Suspend(); }
    public void Suspend() { timer.Stop(); clock.Stop(); }
    public void Resume() { if (visible) { clock.Start(); timer.Start(); } }
    private void Draw()
    {
        var count = LoadingShape.Draw(clock.Elapsed.TotalSeconds, coordinates);
        outline.ResetPath();
        outline.AddMoveTo(coordinates[0], coordinates[1]);
        for (var i = 0; i < count; i += 8)
            outline.AddCubicTo(coordinates[i + 2], coordinates[i + 3], coordinates[i + 4], coordinates[i + 5], coordinates[i + 6], coordinates[i + 7]);
        outline.Close();
    }
    public void Dispose() { timer.Stop(); timer.Dispose(); clock.Stop(); View.RemoveDrawable(outline); outline.Dispose(); View.Dispose(); }
}
