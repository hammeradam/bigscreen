using System;
namespace CineSphere.Direct.Host;

public enum HostStage { ProviderOpen, ReturnToApp, Pause, Resume, FocusStart, EvaluateStart, EvaluateComplete, EvaluateFailed, ProviderInput, PageLoaded, PageError, BannerShown, Terminate, DeferredFailed }
// This DTO intentionally cannot contain page content, URLs or field values.
public sealed record HostTrace(DateTimeOffset At, HostStage Stage, HostMode Mode, long Generation, long OperationId);
