import { useEffect, useRef, type KeyboardEvent } from "react";
import { useLatest } from "../../app/useLatest";
import { seekStep } from "../../lib/seekAcceleration";
export function useHoldSeek(jump: (delta: number) => void) {
  const latest = useLatest(jump);
  const held = useRef<{ code: number; direction: number; since: number }>();
  const timer = useRef<ReturnType<typeof setInterval>>();
  const stop = () => {
    clearInterval(timer.current);
    timer.current = undefined;
    held.current = undefined;
  };
  useEffect(() => {
    const release = (event: globalThis.KeyboardEvent) => {
      if (event.keyCode === held.current?.code) stop();
    };
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("keyup", release);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", stop);
    window.addEventListener("direct-suspend", stop);
    return () => {
      stop();
      document.removeEventListener("keyup", release);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", stop);
      window.removeEventListener("direct-suspend", stop);
    };
  }, []);
  const start = (event: KeyboardEvent, direction: number) => {
    event.preventDefault();
    event.stopPropagation();
    if (
      held.current?.code === event.keyCode &&
      held.current.direction === direction
    )
      return;
    stop();
    held.current = { code: event.keyCode, direction, since: performance.now() };
    latest.current(direction * 10);
    if (
      !event.nativeEvent.isTrusted &&
      !(
        event.nativeEvent as globalThis.KeyboardEvent & {
          cinesphereHold?: boolean;
        }
      ).cinesphereHold
    ) {
      stop();
      return;
    }
    // Own the repeat cadence so TV/browser key-repeat settings do not change speed.
    timer.current = setInterval(() => {
      const value = held.current;
      if (value)
        latest.current(
          value.direction * seekStep(performance.now() - value.since),
        );
    }, 400);
  };
  return { start, stop };
}
