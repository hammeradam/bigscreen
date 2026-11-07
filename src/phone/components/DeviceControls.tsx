import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DirectStatus } from "../../platform/directProtocol";
import type { RemoteActions } from "../useRemote";

export function DeviceControls({
  device,
  disabled,
  command,
  error = "",
}: {
  device: DirectStatus["device"];
  disabled: boolean;
  command: RemoteActions["command"];
  error?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [confirmPower, setConfirmPower] = useState(false);
  const powerTrigger = useRef<HTMLButtonElement>(null);
  const cancelPower = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useLayoutEffect(() => {
    if (confirmPower) cancelPower.current?.focus();
    else if (wasConfirming.current && document.activeElement === document.body)
      powerTrigger.current?.focus();
    wasConfirming.current = confirmPower;
  }, [confirmPower]);
  useEffect(() => {
    if (!confirmPower) return;
    const timer = setTimeout(() => setConfirmPower(false), 6000);
    return () => clearTimeout(timer);
  }, [confirmPower]);
  if (!device) return null;
  const volume = device.volume ?? null;
  const sendDevice = async (value: Parameters<RemoteActions["command"]>[0]) => {
    setFailed(false);
    setFailed(!(await command(value)));
  };
  const send = (action: "up" | "down" | "mute") =>
    void sendDevice({ type: "volume", action });
  return (
    <section id="device-controls">
      <div className="device-heading">
        <span>TV controls</span>
        <span id="volume-level" aria-live="polite">
          {volume
            ? volume.muted
              ? "Muted"
              : `Volume ${volume.level} / ${volume.max}`
            : "TV volume"}
        </span>
      </div>
      {failed && (
        <p role="status">{error || "TV control was not sent. Try again."}</p>
      )}
      <div className="device-actions" role="group" aria-label="TV volume">
        <button
          id="volume-down"
          type="button"
          disabled={disabled}
          aria-label="Volume down"
          onClick={() => send("down")}
        >
          Volume −
        </button>
        <button
          id="volume-mute"
          type="button"
          disabled={disabled}
          aria-label={volume?.muted ? "Unmute" : "Mute"}
          aria-pressed={volume?.muted ?? false}
          onClick={() => send("mute")}
        >
          {volume?.muted ? "Unmute" : "Mute"}
        </button>
        <button
          id="volume-up"
          type="button"
          disabled={disabled}
          aria-label="Volume up"
          onClick={() => send("up")}
        >
          Volume +
        </button>
      </div>
      {device.canPowerOff &&
        (confirmPower ? (
          <div
            className="device-power-confirm"
            role="group"
            aria-label="Confirm TV power off"
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              setConfirmPower(false);
            }}
          >
            <span>Turn off the TV?</span>
            <button
              id="power-off-confirm"
              type="button"
              disabled={disabled}
              onClick={() => {
                setConfirmPower(false);
                void sendDevice({ type: "power", action: "off" });
              }}
            >
              Turn off
            </button>
            <button
              id="power-off-cancel"
              ref={cancelPower}
              type="button"
              onClick={() => setConfirmPower(false)}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            id="power-off"
            ref={powerTrigger}
            type="button"
            className="subtle wide"
            disabled={disabled}
            onClick={() => setConfirmPower(true)}
          >
            Turn off TV
          </button>
        ))}
    </section>
  );
}
