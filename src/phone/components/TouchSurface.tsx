import type { RemoteActions } from "../useRemote";
import type { Layout } from "../core/transport";

export function TouchSurface({
  provider,
  layout,
  disabled,
  actions,
}: {
  provider: boolean;
  layout: Layout;
  disabled: boolean;
  actions: RemoteActions;
}) {
  const point = (event: React.PointerEvent<HTMLDivElement>) => ({
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
  });
  return (
    <section id="touch-section" hidden={!provider && layout !== "touchpad"}>
      <h3 id="touch-heading">{provider ? "Provider touchpad" : "Touchpad"}</h3>
      <p id="touch-hint">
        {provider
          ? "Swipe to move the cursor. Use Click to select."
          : "Swipe to move around the TV. Tap once for OK."}
      </p>
      <div
        id="touch-surface"
        className="touch-surface"
        role="region"
        aria-label={
          provider ? "Swipe to move TV cursor" : "Swipe to navigate the TV"
        }
        onPointerDown={(event) => {
          if (disabled) return;
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {}
          actions.touchDown(point(event));
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          if (disabled) return;
          actions.touchMove(point(event));
          event.preventDefault();
        }}
        onPointerUp={(event) => {
          if (disabled) return;
          actions.touchUp(point(event));
          event.preventDefault();
        }}
        onPointerCancel={(event) => actions.touchCancel(event.pointerId)}
        onLostPointerCapture={(event) => actions.touchCancel(event.pointerId)}
      >
        {provider ? "Swipe here" : "Swipe or tap here"}
      </div>
      <button
        id="click"
        className="wide"
        hidden={!provider}
        disabled={disabled}
        onClick={() => {
          if (provider) void actions.command({ type: "click" });
        }}
      >
        Click at cursor
      </button>
    </section>
  );
}
