using CineSphere.Direct.Host;

internal static class LoadingShapeCases
{
    public static void Run(Action<bool, string> check)
    {
        check(LoadingShape.ShapeCount == 7, "Material loader uses all seven reference silhouettes");
        var buffer = new float[LoadingShape.CoordinateCount];
        for (var frame = 0; frame <= 1800; frame++)
        {
            var count = LoadingShape.Draw(frame / 60d, buffer);
            if (count % 8 != 0) throw new Exception("loading path must contain complete cubic curves");
            for (var i = 0; i < count; i++)
                if (!float.IsFinite(buffer[i]) || buffer[i] < 4 || buffer[i] > 60)
                    throw new Exception("loading curves must stay inside the canvas while rotating");
            for (var i = 0; i < count; i += 8)
            {
                var next = (i + 8) % count;
                if (Math.Abs(buffer[i + 6] - buffer[next]) > .001 || Math.Abs(buffer[i + 7] - buffer[next + 1]) > .001)
                    throw new Exception("loading path must be closed without gaps between cubic curves");
            }
        }
        check(true, "loading cubic curves are finite, closed and inside the canvas across 30 seconds");
        // Morph pairs have different curve counts/start anchors. Compare the
        // actual outlines, not curve indices, at every shape and rotation seam.
        for (var step = 1; step <= 28; step++)
        {
            var before = Sample(step * LoadingShape.ShapeSeconds - .000001);
            var after = Sample(step * LoadingShape.ShapeSeconds + .000001);
            if (Distance(before, after) > .15 || Distance(after, before) > .15)
                throw new Exception("loading silhouette jumps at morph boundary " + step);
        }
        var a = Sample(4.666 - .000001); var b = Sample(4.666 + .000001);
        check(Distance(a, b) < .02, "global rotation wraps without a visible jump");
        check(true, "loading silhouette stays continuous across seven shapes and quarter-rotation seams");
        check(Distance(Sample(0), Sample(.65 * 3)) > 1, "loading silhouette visibly changes");
        foreach (var time in new[] { -1d, double.NaN, double.PositiveInfinity })
            check(Distance(Sample(0), Sample(time)) < .0001, "invalid animation time resets to the initial shape");
    }

    private static List<(double X, double Y)> Sample(double time)
    {
        var path = new float[LoadingShape.CoordinateCount];
        var count = LoadingShape.Draw(time, path);
        var points = new List<(double X, double Y)>();
        for (var i = 0; i < count; i += 8)
            for (var j = 0; j < 32; j++)
            {
                var t = j / 32d; var u = 1 - t;
                double At(int axis) => u * u * u * path[i + axis] + 3 * u * u * t * path[i + 2 + axis]
                    + 3 * u * t * t * path[i + 4 + axis] + t * t * t * path[i + 6 + axis];
                points.Add((At(0), At(1)));
            }
        return points;
    }

    private static double Distance(List<(double X, double Y)> source, List<(double X, double Y)> target)
    {
        var maximum = 0d;
        foreach (var p in source)
        {
            var nearest = double.PositiveInfinity;
            for (var i = 0; i < target.Count; i++)
            {
                var a = target[i]; var b = target[(i + 1) % target.Count];
                var dx = b.X - a.X; var dy = b.Y - a.Y; var length = dx * dx + dy * dy;
                var t = length == 0 ? 0 : Math.Clamp(((p.X - a.X) * dx + (p.Y - a.Y) * dy) / length, 0, 1);
                nearest = Math.Min(nearest, Math.Pow(p.X - a.X - t * dx, 2) + Math.Pow(p.Y - a.Y - t * dy, 2));
            }
            maximum = Math.Max(maximum, nearest);
        }
        return Math.Sqrt(maximum);
    }
}
