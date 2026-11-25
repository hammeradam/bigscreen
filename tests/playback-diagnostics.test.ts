import { afterEach, expect, it, vi } from "vitest";
import { observeStreamDiagnostics } from "../src/lib/playbackDiagnostics";
afterEach(() => vi.useRealTimers());

it("reports decoded dimensions and bounded metrics without source/error text", () => {
  vi.useFakeTimers();
  const element = Object.assign(new EventTarget(), {
    currentTime: 2.5,
    duration: 100,
    videoWidth: 1150,
    videoHeight: 480,
    readyState: 4,
    paused: false,
    ended: false,
    error: null,
    src: "https://secret.invalid/signed?token=private",
    webkitDecodedFrameCount: 30,
    getVideoPlaybackQuality: () => ({
      totalVideoFrames: 35,
      droppedVideoFrames: 5,
    }),
  });
  const send = vi.fn();
  const stop = observeStreamDiagnostics(
    element as unknown as HTMLVideoElement,
    "current-launch",
    () => "",
    send,
  );
  expect(send).toHaveBeenLastCalledWith({
    kind: "stream-telemetry",
    launchId: "current-launch",
    state: "playing",
    time: 2.5,
    duration: 100,
    width: 1150,
    height: 480,
    decodedFrames: 30,
    presentedFrames: 30,
  });
  element.paused = true;
  element.dispatchEvent(new Event("pause"));
  expect(send.mock.lastCall?.[0].state).toBe("paused");
  expect(JSON.stringify(send.mock.calls)).not.toContain("secret.invalid");
  expect(send.mock.lastCall?.[0]).not.toHaveProperty("provider");
  stop();
  const calls = send.mock.calls.length;
  vi.advanceTimersByTime(10000);
  element.dispatchEvent(new Event("playing"));
  expect(send).toHaveBeenCalledTimes(calls);
});

it("uses controlled failure categories and does not invent a frame count", () => {
  vi.useFakeTimers();
  const element = Object.assign(new EventTarget(), {
    currentTime: Infinity,
    duration: NaN,
    videoWidth: 0,
    videoHeight: 0,
    readyState: 0,
    paused: false,
    ended: false,
    error: null,
  });
  const send = vi.fn();
  const stop = observeStreamDiagnostics(
    element as unknown as HTMLVideoElement,
    "launch",
    () =>
      "This TV cannot decode this stream's video. https://private.invalid/token",
    send,
  );
  expect(send.mock.lastCall?.[0]).toMatchObject({
    state: "error",
    errorCode: "unsupported-codec",
    decodedFrames: null,
    time: 0,
    duration: 0,
  });
  expect(JSON.stringify(send.mock.calls)).not.toContain("private.invalid");
  stop();
});

it("records stalls and both ends of seeks immediately, without treating a stalled download as a playback stall", () => {
  vi.useFakeTimers();
  const element = Object.assign(new EventTarget(), {
    currentTime: 20,
    duration: 100,
    videoWidth: 1280,
    videoHeight: 720,
    readyState: 4,
    paused: false,
    seeking: false,
    ended: false,
    error: null,
  });
  const send = vi.fn();
  const stop = observeStreamDiagnostics(
    element as unknown as HTMLVideoElement,
    "launch",
    () => "",
    send,
  );
  // Network stalled does not mean playback stopped when data remains buffered.
  element.dispatchEvent(new Event("stalled"));
  expect(send.mock.lastCall?.[0].state).toBe("playing");
  element.readyState = 2;
  element.dispatchEvent(new Event("waiting"));
  expect(send.mock.lastCall?.[0]).toMatchObject({
    state: "buffering",
    time: 20,
  });
  vi.advanceTimersByTime(5000);
  expect(send.mock.lastCall?.[0].state).toBe("buffering");
  element.readyState = 1;
  element.seeking = true;
  element.currentTime = 24;
  element.dispatchEvent(new Event("seeking"));
  expect(send.mock.lastCall?.[0]).toMatchObject({ state: "seeking", time: 24 });
  element.readyState = 2;
  element.seeking = false;
  element.dispatchEvent(new Event("seeked"));
  expect(send.mock.lastCall?.[0].state).toBe("buffering");
  element.readyState = 4;
  element.dispatchEvent(new Event("playing"));
  expect(send.mock.lastCall?.[0].state).toBe("playing");
  stop();
  const calls = send.mock.calls.length;
  for (const name of ["waiting", "stalled", "seeking", "seeked"])
    element.dispatchEvent(new Event(name));
  expect(send).toHaveBeenCalledTimes(calls);
});
