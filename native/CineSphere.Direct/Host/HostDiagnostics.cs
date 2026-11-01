using System;
namespace CineSphere.Direct.Host;

public enum HostStage { ProviderOpen, ReturnToApp, Pause, Resume, FocusStart, FocusReady, EvaluateStart, EvaluateDispatched, EvaluateComplete, EvaluateFailed, ProviderInput, PageLoaded, PageError, BannerShown, Terminate, DeferredFailed }
// This DTO intentionally cannot contain page content, URLs or field values.
// Detail carries only a controlled input identity such as a remote key name.
public sealed record HostTrace(DateTimeOffset At, HostStage Stage, HostMode Mode, long Generation, long OperationId, string? Detail = null);
