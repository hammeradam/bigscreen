using System;
using System.Collections.Generic;
using System.Linq;
using Timer = Tizen.NUI.Timer;

namespace CineSphere.Direct.Host;

// Every method runs on the NUI owner thread. Completed handles are released on
// the existing pump, after the native Tick callback has returned.
public sealed class NuiScheduler : IUiScheduler, IDisposable
{
    private readonly HashSet<Ticket> tickets = new();
    private readonly Action<Exception> report;
    private bool disposed;
    public NuiScheduler(Action<Exception> report) { this.report = report; }
    public IDisposable Schedule(TimeSpan delay, Action action)
    {
        if (disposed) throw new ObjectDisposedException(nameof(NuiScheduler));
        var ticket = new Ticket(this, (uint)Math.Clamp(delay.TotalMilliseconds, 1, uint.MaxValue), action);
        tickets.Add(ticket);
        try { ticket.Start(); return ticket; }
        catch { ticket.Dispose(); throw; }
    }
    public void CollectCompleted()
    {
        foreach (var ticket in tickets.Where(ticket => ticket.Completed).ToArray())
            try { ticket.Dispose(); } catch (Exception ex) { report(ex); }
    }
    public void Dispose()
    {
        disposed = true;
        foreach (var ticket in tickets.ToArray())
            try { ticket.Dispose(); } catch (Exception ex) { report(ex); }
    }
    private sealed class Ticket : IDisposable
    {
        private readonly NuiScheduler owner;
        private readonly Timer timer;
        private readonly Action action;
        private bool cancelled, firing, released;
        public bool Completed { get; private set; }
        public Ticket(NuiScheduler owner, uint delay, Action action)
        {
            this.owner = owner;
            this.action = action;
            timer = new Timer(delay);
            timer.Tick += OnTick;
        }
        public void Start() => timer.Start();
        private bool OnTick(object sender, Timer.TickEventArgs args)
        {
            firing = true;
            try { if (!cancelled) action(); }
            catch (Exception ex) { owner.report(ex); }
            finally { firing = false; Completed = true; }
            return false;
        }
        public void Dispose()
        {
            if (released) return;
            cancelled = true;
            if (firing) { Completed = true; return; }
            released = true;
            owner.tickets.Remove(this);
            try { timer.Stop(); }
            finally { timer.Dispose(); }
        }
    }
}
