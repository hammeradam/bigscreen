namespace CineSphere.Cursor;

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
