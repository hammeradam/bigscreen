import { postNativeMessage } from "../platform/nativeBridge";

/** Only media counters and controlled categories cross the native bridge. */
export function observeStreamDiagnostics(
  video: HTMLVideoElement,
  launchId: string,
  error: () => string,
  send: (value: Record<string, unknown>) => void = postNativeMessage,
) {
  const bounded = (value: number, max: number) =>
    Number.isFinite(value) && value >= 0 && value <= max ? value : 0;
  const sample = () => {
    const failure = error();
    const state =
      failure || video.error
        ? "error"
        : video.ended
          ? "ended"
          : video.readyState < 2
            ? "loading"
            : video.paused
              ? "paused"
              : "playing";
    const counter = (value: number | undefined): number | null =>
      Number.isSafeInteger(value) && value! >= 0 && value! <= 2147483647
        ? value!
        : null;
    const decodedFrames = counter(
      (video as HTMLVideoElement & { webkitDecodedFrameCount?: number })
        .webkitDecodedFrameCount,
    );
    let presentedFrames: number | null = null;
    try {
      const quality = video.getVideoPlaybackQuality?.();
      const total = counter(quality?.totalVideoFrames);
      const dropped = counter(quality?.droppedVideoFrames);
      if (total !== null && dropped !== null && dropped <= total)
        presentedFrames = total - dropped;
    } catch {
      // Some WebViews expose the method but cannot supply a counter.
    }
    const errorCode = /cannot decode/.test(failure)
      ? "unsupported-codec"
      : /did not start|timed out/.test(failure)
        ? "startup-timeout"
        : video.error
          ? "media-error"
          : "stream-error";
    send({
      kind: "stream-telemetry",
      launchId,
      state,
      time: bounded(video.currentTime, 86400),
      duration: bounded(video.duration, 86400),
      width: Math.floor(bounded(video.videoWidth, 8192)),
      height: Math.floor(bounded(video.videoHeight, 8192)),
      decodedFrames,
      presentedFrames,
      ...(state === "error" ? { errorCode } : {}),
    });
  };
  const events = ["playing", "pause", "loadeddata", "resize", "ended", "error"];
  for (const event of events) video.addEventListener(event, sample);
  const timer = setInterval(sample, 5000);
  sample();
  return () => {
    clearInterval(timer);
    for (const event of events) video.removeEventListener(event, sample);
  };
}
