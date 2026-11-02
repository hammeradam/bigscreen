import { useEffect, useRef } from "react";
import type { DirectStatus } from "../../platform/directProtocol";
import type { RemoteActions } from "../useRemote";

export function Playback({
  playback,
  seekValue,
  seekMax,
  seekTime,
  disabled,
  actions,
}: {
  playback: DirectStatus["playback"];
  seekValue: number;
  seekMax: number;
  seekTime: string;
  disabled: boolean;
  actions: RemoteActions;
}) {
  const seekRef = useRef<HTMLInputElement>(null);
  // Native listeners keep a programmatic value assignment working: React's
  // controlled-input tracker suppresses the synthetic event in that case.
  useEffect(() => {
    const element = seekRef.current;
    if (!element) return;
    const onInput = () => actions.seekInput(Number(element.value));
    const onChange = () => actions.seekRelease(Number(element.value));
    element.addEventListener("input", onInput);
    element.addEventListener("change", onChange);
    return () => {
      element.removeEventListener("input", onInput);
      element.removeEventListener("change", onChange);
    };
  }, [actions]);
  return (
    <section id="playback" hidden={!playback}>
      <h3>Video controls</h3>
      <div className="seekbar">
        <input
          ref={seekRef}
          id="seek"
          type="range"
          min={0}
          max={seekMax}
          step={1}
          value={seekValue}
          aria-label="Playback position"
          disabled={disabled}
        />
        <span id="seek-time">{seekTime}</span>
      </div>
      <div className="row">
        <button
          data-command="play"
          disabled={disabled}
          onClick={() => void actions.command({ type: "play" })}
        >
          Play
        </button>
        <button
          data-command="pause"
          disabled={disabled}
          onClick={() => void actions.command({ type: "pause" })}
        >
          Pause
        </button>
      </div>
      <div className="row">
        <button
          data-command="seek"
          data-delta={-10}
          disabled={disabled}
          onClick={() => void actions.command({ type: "seek", delta: -10 })}
        >
          −10 sec
        </button>
        <button
          data-command="seek"
          data-delta={10}
          disabled={disabled}
          onClick={() => void actions.command({ type: "seek", delta: 10 })}
        >
          +10 sec
        </button>
        <button
          data-command="mute"
          disabled={disabled}
          onClick={() => void actions.command({ type: "mute" })}
        >
          Mute / unmute
        </button>
      </div>
    </section>
  );
}
