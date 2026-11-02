import type { Layout } from "../core/transport";

export function LayoutSwitch({
  layout,
  disabled,
  onChange,
}: {
  layout: Layout;
  disabled: boolean;
  onChange: (value: Layout) => void;
}) {
  return (
    <div
      className="layout-switch"
      role="group"
      aria-label="Remote control layout"
    >
      <button
        id="layout-buttons"
        aria-pressed={layout === "buttons"}
        disabled={disabled}
        onClick={() => onChange("buttons")}
      >
        Buttons
      </button>
      <button
        id="layout-touchpad"
        aria-pressed={layout === "touchpad"}
        disabled={disabled}
        onClick={() => onChange("touchpad")}
      >
        Touchpad
      </button>
    </div>
  );
}
