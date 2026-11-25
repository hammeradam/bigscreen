// Load a hidden candidate before replacing a working subtitle. Keeping the
// candidate outside React state lets the current track remain active on error.
export function stageSubtitle(
  video: HTMLVideoElement,
  url: string,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const candidate = document.createElement("track");
    candidate.kind = "subtitles";
    candidate.src = url;
    const finish = (error?: Error) => {
      clearTimeout(timer);
      candidate.removeEventListener("load", loaded);
      candidate.removeEventListener("error", failed);
      signal?.removeEventListener("abort", aborted);
      candidate.remove();
      if (error) reject(error);
      else resolve();
    };
    const failed = () =>
      finish(
        new Error(
          "That subtitle could not be loaded. Your current subtitles are still selected.",
        ),
      );
    const aborted = () =>
      finish(new DOMException("Subtitle selection cancelled", "AbortError"));
    const loaded = () => (candidate.track.cues?.length ? finish() : failed());
    const timer = setTimeout(failed, 10000);
    candidate.addEventListener("load", loaded);
    candidate.addEventListener("error", failed);
    signal?.addEventListener("abort", aborted, { once: true });
    if (signal?.aborted) {
      aborted();
      return;
    }
    video.append(candidate);
    candidate.track.mode = "hidden";
  });
}
export async function stageSubtitleText(
  video: HTMLVideoElement,
  text: string,
  signal: AbortSignal,
): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
  try {
    await stageSubtitle(video, url, signal);
  } finally {
    URL.revokeObjectURL(url);
  }
}
