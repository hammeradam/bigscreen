namespace CineSphere.Direct.Host;

public enum HostMode { App, ProviderLoading, ProviderActive, ProviderSuspended }
public sealed record HostState(HostMode Mode, long Generation, bool Active, int PendingEvaluations, int PendingDeferred);
public sealed record HostHealth(string Mode, long Generation, bool Active, int PendingEvaluations, int PendingDeferred, bool HardwareVideo, bool VideoPending);
