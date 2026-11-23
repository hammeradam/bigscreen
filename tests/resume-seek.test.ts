import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { confirmResumeSeek } from "../src/features/playback/resumeSeek";

class Video extends EventTarget {
  readyState = 1;
  seeking = false;
  position = 0;
  discard = 0;
  writes = 0;
  get currentTime() {
    return this.position;
  }
  set currentTime(value: number) {
    this.writes++;
    if (this.discard-- > 0) return;
    this.position = value;
  }
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("retries an ignored seek and confirms only the observed target", () => {
  const video = new Video();
  video.discard = 1;
  const confirmed = vi.fn();
  const failed = vi.fn();
  confirmResumeSeek(video, 125, confirmed, failed);
  expect(confirmed).not.toHaveBeenCalled();
  vi.advanceTimersByTime(750);
  expect(video.currentTime).toBe(125);
  expect(confirmed).toHaveBeenCalledOnce();
  expect(failed).not.toHaveBeenCalled();
  const writes = video.writes;
  vi.advanceTimersByTime(10000);
  expect(video.writes).toBe(writes);
});
it("waits for seeking to finish even when the time getter shows the target", () => {
  const video = new Video();
  video.position = 125;
  video.seeking = true;
  const confirmed = vi.fn();
  confirmResumeSeek(video, 125, confirmed, vi.fn());
  expect(confirmed).not.toHaveBeenCalled();
  expect(video.writes).toBe(0);
  video.seeking = false;
  video.dispatchEvent(new Event("seeked"));
  expect(confirmed).toHaveBeenCalledOnce();
});
it("fails once after ten seconds if the engine cannot seek", () => {
  const video = new Video();
  video.discard = Infinity;
  const confirmed = vi.fn();
  const failed = vi.fn();
  confirmResumeSeek(video, 125, confirmed, failed);
  vi.advanceTimersByTime(10000);
  expect(failed).toHaveBeenCalledOnce();
  expect(confirmed).not.toHaveBeenCalled();
  const writes = video.writes;
  vi.advanceTimersByTime(10000);
  video.dispatchEvent(new Event("canplay"));
  expect(failed).toHaveBeenCalledOnce();
  expect(video.writes).toBe(writes);
});
it("confirms zero for start over and cancels work on disposal", () => {
  const video = new Video();
  video.position = 40;
  const confirmed = vi.fn();
  confirmResumeSeek(video, 0, confirmed, vi.fn());
  expect(video.currentTime).toBe(0);
  vi.advanceTimersByTime(250);
  expect(confirmed).toHaveBeenCalledOnce();
  video.discard = Infinity;
  const failed = vi.fn();
  const stop = confirmResumeSeek(video, 125, vi.fn(), failed);
  stop();
  const writes = video.writes;
  vi.advanceTimersByTime(20000);
  video.dispatchEvent(new Event("seeked"));
  expect(failed).not.toHaveBeenCalled();
  expect(video.writes).toBe(writes);
});
it("retries assignments that throw while the timeline is unavailable", () => {
  const video = new Video();
  const setter = Object.getOwnPropertyDescriptor(
    Video.prototype,
    "currentTime",
  )!;
  Object.defineProperty(video, "currentTime", {
    get: () => video.position,
    set(value: number) {
      if (video.writes++ === 0) throw new Error("not seekable yet");
      setter.set!.call(video, value);
    },
  });
  const confirmed = vi.fn();
  confirmResumeSeek(video, 125, confirmed, vi.fn());
  vi.advanceTimersByTime(750);
  expect(confirmed).toHaveBeenCalledOnce();
});
it("does not confirm an optimistic assignment that rolls back before the next sample", () => {
  const video = new Video();
  const confirmed = vi.fn();
  confirmResumeSeek(video, 125, confirmed, vi.fn());
  // Some engines echo an assigned time before their timeline accepts it.
  expect(video.currentTime).toBe(125);
  expect(confirmed).not.toHaveBeenCalled();
  video.position = 0;
  video.dispatchEvent(new Event("timeupdate"));
  expect(confirmed).not.toHaveBeenCalled();
  vi.advanceTimersByTime(750);
  expect(confirmed).toHaveBeenCalledOnce();
});
