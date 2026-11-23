type SeekVideo = Pick<
  HTMLVideoElement,
  | "currentTime"
  | "readyState"
  | "seeking"
  | "addEventListener"
  | "removeEventListener"
>;

/** A currentTime assignment alone does not prove a media engine applied it. */
export function confirmResumeSeek(
  video: SeekVideo,
  target: number,
  confirmed: () => void,
  failed: () => void,
): () => void {
  const deadline = Date.now() + 10000;
  let lastSeek = -Infinity;
  let stopped = false;
  let assigning = false;
  const events = ["seeked", "canplay", "loadeddata", "timeupdate", "progress"];
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    stopped = true;
    clearInterval(timer);
    for (const event of events) video.removeEventListener(event, check);
  };
  const atTarget = () =>
    video.readyState >= 1 &&
    !video.seeking &&
    Math.abs(video.currentTime - target) <= 0.5;
  const check = () => {
    if (stopped || assigning) return;
    if (atTarget()) {
      stop();
      confirmed();
      return;
    }
    if (Date.now() >= deadline) {
      stop();
      failed();
      return;
    }
    // Do not continually restart an asynchronous seek that is still running.
    if (video.readyState < 1 || video.seeking || Date.now() - lastSeek < 500)
      return;
    lastSeek = Date.now();
    try {
      assigning = true;
      video.currentTime = target;
    } catch {
      // Some engines expose metadata before allowing a seek. Retry boundedly.
    } finally {
      assigning = false;
    }
    // Observe the result on a later media event/tick: a setter may echo a
    // requested time before the media engine accepts it.
  };
  for (const event of events) video.addEventListener(event, check);
  timer = setInterval(check, 250);
  check();
  return stop;
}
