using System;
using System.Text.Json;

namespace CineSphere.Direct.Host;

// Material 3 Expressive's indeterminate LoadingIndicator, adapted to a 64px canvas.
// Matched cubic curves come from AndroidX, not perimeter samples of guessed shapes.
internal static class LoadingShape
{
    public const double ShapeSeconds = .65;
    public const int ShapeCount = 7;
    private static readonly double[][][] Morphs;
    private static readonly double Scale;
    public static readonly int CoordinateCount;

    static LoadingShape()
    {
        using var data = JsonDocument.Parse(LoadingShapeData.Json);
        Scale = data.RootElement.GetProperty("scale").GetDouble() * 64 * 38 / 48;
        Morphs = JsonSerializer.Deserialize<double[][][]>(data.RootElement.GetProperty("morphs").GetRawText())!;
        foreach (var morph in Morphs) CoordinateCount = Math.Max(CoordinateCount, morph[0].Length);
    }

    // Caller owns the buffer; no per-frame allocation. Each cubic contains
    // anchor0, control0, control1, anchor1 as eight x/y coordinates.
    public static int Draw(double seconds, float[] coordinates)
    {
        if (coordinates.Length < CoordinateCount) throw new ArgumentException("Loading path buffer is too small", nameof(coordinates));
        if (!double.IsFinite(seconds) || seconds < 0) seconds = 0;
        var phase = seconds / ShapeSeconds;
        var step = Math.Floor(phase);
        var elapsed = (phase - step) * ShapeSeconds;
        // Damping ratio .6, stiffness 200. Normalize at the 650ms boundary
        // for deterministic, continuous settling when frames are delayed.
        double Response(double t)
        {
            var omega = Math.Sqrt(200);
            return 1 - Math.Exp(-.6 * omega * t) * (Math.Cos(.8 * omega * t) + .75 * Math.Sin(.8 * omega * t));
        }
        var spring = Response(elapsed) / Response(ShapeSeconds);
        var progress = Math.Clamp(spring, 0, 1);
        var morph = Morphs[(int)(step % ShapeCount)];
        var minX = double.PositiveInfinity; var minY = double.PositiveInfinity;
        var maxX = double.NegativeInfinity; var maxY = double.NegativeInfinity;
        for (var i = 0; i < morph[0].Length; i += 2)
        {
            var x = morph[0][i] + (morph[1][i] - morph[0][i]) * progress;
            var y = morph[0][i + 1] + (morph[1][i + 1] - morph[0][i + 1]) * progress;
            coordinates[i] = (float)x; coordinates[i + 1] = (float)y;
        }
        // Matched curves are subdivided differently in neighboring morphs.
        // Control-point bounds would shift the center at a seam; use curve extrema.
        for (var i = 0; i < morph[0].Length; i += 8)
        {
            Bounds(coordinates[i], coordinates[i + 2], coordinates[i + 4], coordinates[i + 6], ref minX, ref maxX);
            Bounds(coordinates[i + 1], coordinates[i + 3], coordinates[i + 5], coordinates[i + 7], ref minY, ref maxY);
        }
        var cx = (minX + maxX) / 2; var cy = (minY + maxY) / 2;
        var angle = ((step % 4 + 1 + spring) * 90 + seconds % 4.666 / 4.666 * 360) * Math.PI / 180;
        var cos = Math.Cos(angle); var sin = Math.Sin(angle);
        for (var i = 0; i < morph[0].Length; i += 2)
        {
            var x = (coordinates[i] - cx) * Scale; var y = (coordinates[i + 1] - cy) * Scale;
            coordinates[i] = (float)(32 + x * cos - y * sin);
            coordinates[i + 1] = (float)(32 + x * sin + y * cos);
        }
        return morph[0].Length;
    }

    private static void Bounds(double a, double b, double c, double d, ref double min, ref double max)
    {
        min = Math.Min(min, Math.Min(a, d)); max = Math.Max(max, Math.Max(a, d));
        var aa = -a + 3 * b - 3 * c + d; var bb = 2 * (a - 2 * b + c); var cc = b - a;
        if (Math.Abs(aa) < 1e-10)
        {
            if (Math.Abs(bb) > 1e-10) Extremum(-cc / bb, a, b, c, d, ref min, ref max);
        }
        else
        {
            var discriminant = bb * bb - 4 * aa * cc;
            if (discriminant < 0) return;
            var root = Math.Sqrt(discriminant);
            Extremum((-bb + root) / (2 * aa), a, b, c, d, ref min, ref max);
            Extremum((-bb - root) / (2 * aa), a, b, c, d, ref min, ref max);
        }
    }

    private static void Extremum(double t, double a, double b, double c, double d, ref double min, ref double max)
    {
        if (t <= 0 || t >= 1) return;
        var u = 1 - t;
        var value = u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
        min = Math.Min(min, value); max = Math.Max(max, value);
    }
}
