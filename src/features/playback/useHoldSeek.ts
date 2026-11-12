import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useLatest } from "../../app/useLatest";
import { seekStep } from "../../lib/seekAcceleration";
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
    target: number;
  }>();
  const timer = useRef<ReturnType<typeof setInterval>>();
  const [preview, setPreview] = useState<{ target: number; delta: number }>();
  const stop = useCallback(() => {
    clearInterval(timer.current);
    timer.current = undefined;
    held.current = undefined;
    setPreview(undefined);
  }, []);
  const finish = useCallback(() => {
    const value = held.current;
    stop();
    if (value) latest.current.commit(value.target);
  }, [latest, stop]);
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
      clearInterval(timer.current);
      held.current = undefined;
      document.removeEventListener("keyup", release);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", stop);
      window.removeEventListener("direct-suspend", stop);
    };
  }, [finish, stop]);
  const advance = () => {
    const value = held.current;
    if (!value) return;
    value.target = Math.max(
      0,
      Math.min(
        Math.max(0, latest.current.duration - 0.1),
        value.target +
          value.direction * seekStep(performance.now() - value.since),
      ),
    );
    setPreview({ target: value.target, delta: value.target - value.origin });
    latest.current.activity();
  };
  const start = (event: KeyboardEvent, direction: number) => {
    event.preventDefault();
    event.stopPropagation();
    if (
      !event.nativeEvent.isTrusted &&
      !(
        event.nativeEvent as globalThis.KeyboardEvent & {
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
    const previous = held.current;
    clearInterval(timer.current);
    held.current = {
      code: event.keyCode,
      direction,
      since: performance.now(),
      origin: previous?.origin ?? latest.current.getTime(),
      target: previous?.target ?? latest.current.getTime(),
    };
    advance();
    timer.current = setInterval(advance, 400);
  };
  return { start, stop, preview };
}
