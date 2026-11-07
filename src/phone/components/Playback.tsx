import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { DirectStatus } from "../../platform/directProtocol";
import { describeTime } from "../core/playback";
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
          aria-valuetext={`${describeTime(seekValue)} of ${describeTime(seekMax)}`}
          disabled={disabled}
        />
        <span id="seek-time">{seekTime}</span>
      </div>
      <div className="row">
        <button
          className="primary playback-toggle"
          data-command={playback?.playing ? "pause" : "play"}
          disabled={disabled}
          onClick={() =>
            void actions.command({ type: playback?.playing ? "pause" : "play" })
          }
        >
          {playback?.playing ? (
            <Pause size={22} aria-hidden="true" />
          ) : (
            <Play size={22} aria-hidden="true" />
          )}
          {playback?.playing ? "Pause" : "Play"}
        </button>
      </div>
      <div className="row">
        <button
          data-command="seek"
          data-delta={-10}
          disabled={disabled}
          onClick={() => void actions.command({ type: "seek", delta: -10 })}
        >
          <RotateCcw size={18} aria-hidden="true" /> −10 sec
        </button>
        <button
          data-command="seek"
          data-delta={10}
          disabled={disabled}
          onClick={() => void actions.command({ type: "seek", delta: 10 })}
        >
          <RotateCw size={18} aria-hidden="true" /> +10 sec
        </button>
        <button
          data-command="mute"
          aria-label="Mute video audio"
          aria-pressed={playback?.muted ?? false}
          disabled={disabled}
          onClick={() => void actions.command({ type: "mute" })}
        >
          {playback?.muted ? (
            <VolumeX size={18} aria-hidden="true" />
          ) : (
            <Volume2 size={18} aria-hidden="true" />
          )}
          {playback?.muted ? "Video muted" : "Mute video"}
        </button>
      </div>
    </section>
  );
}
