using System;
namespace CineSphere.Direct;

// A monotonic clock keeps the idle deadline independent of wall-clock changes.
public sealed class CursorIdle
{
    private readonly Func<long> clock;
    private long lastInput;
    public CursorIdle(Func<long>? clock = null) { this.clock = clock ?? (() => Environment.TickCount64); }
    public void Touch() => lastInput = clock();
    public bool Visible => clock() - lastInput < 5000;
}
