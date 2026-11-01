using System;
namespace CineSphere.Direct;

public sealed class CursorMotion
{
    private readonly Func<long> clock;
    private string? heldDirection;
    private long started;
    public CursorMotion(Func<long>? clock = null) { this.clock = clock ?? (() => Environment.TickCount64); }
    public void Reset() => heldDirection = null;
    public (int X, int Y) Step(string direction)
    {
        if (direction is not ("ArrowLeft" or "ArrowRight" or "ArrowUp" or "ArrowDown")) return (0, 0);
        var now = clock();
        if (direction != heldDirection) { heldDirection = direction; started = now; }
        long rampMs = Math.Clamp(now - started - 250, 0, 1000);
        int step = 6 + (int)(rampMs * 42 / 1000);
        return direction switch
        {
            "ArrowLeft" => (-step, 0), "ArrowRight" => (step, 0),
            "ArrowUp" => (0, -step), _ => (0, step)
        };
    }
}
