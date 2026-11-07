import { useRef } from "react";
import type { PointerEvent, ReactNode } from "react";
import {
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const repeatable = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const repeatDelayMs = 450;
const repeatIntervalMs = 110;

export function Dpad({
  hidden,
  disabled,
  onKey,
}: {
  hidden: boolean;
  disabled: boolean;
  onKey: (key: string, haptic?: boolean) => Promise<boolean>;
}) {
  const repeat = useRef<{ timer?: number; token: number }>({ token: 0 });
  const stop = () => {
    repeat.current.token++;
    if (repeat.current.timer !== undefined) {
      clearTimeout(repeat.current.timer);
      repeat.current.timer = undefined;
    }
  };
  const repeatKey = (key: string, token: number) => {
    if (token !== repeat.current.token) return;
    void onKey(key, false).then((sent) => {
      if (!sent || token !== repeat.current.token) return;
      repeat.current.timer = window.setTimeout(
        () => repeatKey(key, token),
        repeatIntervalMs,
      );
    });
  };
  const start = (key: string, event: PointerEvent<HTMLButtonElement>) => {
    if (disabled || !repeatable.has(key)) return;
    stop();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {}
    const token = repeat.current.token;
    void onKey(key, true);
    repeat.current.timer = window.setTimeout(
      () => repeatKey(key, token),
      repeatDelayMs,
    );
    event.preventDefault();
  };
  const button = (
    key: string,
    label: string,
    className: string,
    text: ReactNode,
  ) => (
    <button
      data-key={key}
      className={className}
      aria-label={label || undefined}
      disabled={disabled}
      onPointerDown={(event) => start(key, event)}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onClick={(event) => {
        if (repeatable.has(key) && event.detail !== 0) return;
        void onKey(key);
      }}
    >
      {text}
    </button>
  );
  return (
    <div id="dpad" className="dpad" aria-label="TV navigation" hidden={hidden}>
      {button(
        "ArrowUp",
        "Up",
        "up",
        <ChevronUp size={24} aria-hidden="true" />,
      )}
      {button(
        "ArrowLeft",
        "Left",
        "left",
        <ChevronLeft size={24} aria-hidden="true" />,
      )}
      {button("Enter", "", "ok", "OK")}
      {button(
        "ArrowRight",
        "Right",
        "right",
        <ChevronRight size={24} aria-hidden="true" />,
      )}
      {button(
        "ArrowDown",
        "Down",
        "down",
        <ChevronDown size={24} aria-hidden="true" />,
      )}
    </div>
  );
}
