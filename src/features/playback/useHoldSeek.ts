import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useLatest } from "../../app/useLatest";
import { seekDistance } from "../../lib/seekAcceleration";
export function useHoldSeek(options: {
  getTime: () => number;
  duration: number;
  jump: (delta: number) => void;
  commit: (target: number) => void;
  activity: () => void;
}) {
  const latest = useLatest(options);
  const held = useRef<{
    code: number;
    direction: number;
    since: number;
    origin: number;
    anchor: number;
    activityAt: number;
    target: number;
  }>();
  const timer = useRef<number>();
  const [preview, setPreview] = useState<{ target: number; delta: number }>();
  const stop = useCallback(() => {
    if (timer.current !== undefined) cancelAnimationFrame(timer.current);
    timer.current = undefined;
    held.current = undefined;
    setPreview(undefined);
  }, []);
  const sample = useCallback(() => {
    const value = held.current;
    if (!value) return;
    value.target = Math.max(
      0,
      Math.min(
        Math.max(0, latest.current.duration - 0.1),
        value.anchor +
          value.direction * seekDistance(performance.now() - value.since),
      ),
    );
    return value;
  }, [latest]);
  const finish = useCallback(() => {
    const value = sample();
    stop();
    if (value) latest.current.commit(value.target);
  }, [latest, sample, stop]);
  useEffect(() => {
    const release = (event: globalThis.KeyboardEvent) => {
      if (event.keyCode === held.current?.code) finish();
    };
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("keyup", release);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", stop);
    window.addEventListener("direct-suspend", stop);
    return () => {
      if (timer.current !== undefined) cancelAnimationFrame(timer.current);
      held.current = undefined;
      document.removeEventListener("keyup", release);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", stop);
      window.removeEventListener("direct-suspend", stop);
    };
  }, [finish, stop]);
  const advance = useCallback(() => {
    const value = sample();
    if (!value) return;
    setPreview({ target: value.target, delta: value.target - value.origin });
    const now = performance.now();
    if (now - value.activityAt >= 500) {
      value.activityAt = now;
      latest.current.activity();
    }
    timer.current = requestAnimationFrame(advance);
  }, [latest, sample]);
  const start = useCallback(
    (event: KeyboardEvent | globalThis.KeyboardEvent, direction: number) => {
      event.preventDefault();
      event.stopPropagation();
      if (
        !Number.isFinite(latest.current.duration) ||
        latest.current.duration <= 0
      )
        return;
      const nativeEvent = "nativeEvent" in event ? event.nativeEvent : event;
      if (
        !nativeEvent.isTrusted &&
        !(
          nativeEvent as globalThis.KeyboardEvent & {
            cinesphereHold?: boolean;
          }
        ).cinesphereHold
      ) {
        latest.current.jump(direction * 10);
        return;
      }
      if (
        held.current?.code === event.keyCode &&
        held.current.direction === direction
      )
        return;
      const previous = sample();
      if (timer.current !== undefined) cancelAnimationFrame(timer.current);
      held.current = {
        code: event.keyCode,
        direction,
        since: performance.now(),
        origin: previous?.origin ?? latest.current.getTime(),
        anchor: previous?.target ?? latest.current.getTime(),
        activityAt: -Infinity,
        target: previous?.target ?? latest.current.getTime(),
      };
      advance();
    },
    [advance, latest, sample],
  );
  useEffect(() => {
    const mediaSeek = (event: globalThis.KeyboardEvent) => {
      if (event.keyCode !== 412 && event.keyCode !== 417) return;
      if (document.querySelector("[data-focus-scope]")) {
        stop();
        return;
      }
      start(event, event.keyCode === 412 ? -1 : 1);
    };
    document.addEventListener("keydown", mediaSeek);
    return () => document.removeEventListener("keydown", mediaSeek);
  }, [start, stop]);
  return { start, stop, preview };
}
