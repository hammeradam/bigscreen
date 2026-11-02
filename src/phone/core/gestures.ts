export type GestureAction =
  | { type: "key"; key: string }
  | { type: "seek"; delta: number }
  | { type: "pointer"; dx: number; dy: number }
  | { type: "click" }
  | { type: "playbackToggle" };
type Mode = "app" | "provider";
type Layout = "buttons" | "touchpad";
type Point = { id: number; x: number; y: number };

const navStep = 40;
const edgeSize = 24;
const edgeTravel = 60;
const seekTravel = 60;
const seekDelta = 10;
const tapDistance = 10;
const tapMoved = 12;
const tapMs = 500;

export function createGestures(options: {
  now?: () => number;
  onAction: (action: GestureAction, haptic: boolean) => void;
}) {
  const now = options.now ?? (() => performance.now());
  const emit = (action: GestureAction, haptic: boolean) =>
    options.onAction(action, haptic);
  let pointer: {
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
    startedAt: number;
  } | null = null;
  let navGesture: {
    id: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: number;
  } | null = null;
  let edgeGesture: { id: number; startX: number; startY: number } | null = null;
  let multiGesture: {
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: number;
    startedAt: number;
  } | null = null;
  const activePointers = new Map<number, { x: number; y: number }>();
  const average = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const center = () => {
    const points = [...activePointers.values()];
    return {
      x: average(points.map((point) => point.x)),
      y: average(points.map((point) => point.y)),
    };
  };
  const startMulti = () => {
    const { x, y } = center();
    multiGesture = {
      startX: x,
      startY: y,
      x,
      y,
      moved: 0,
      startedAt: now(),
    };
  };

  return {
    down(event: Point & { mode: Mode; layout: Layout }) {
      if (event.mode === "provider") {
        activePointers.set(event.id, { x: event.x, y: event.y });
        if (activePointers.size > 1) {
          // A second finger on the provider touchpad seeks instead of dragging.
          pointer = null;
          startMulti();
        } else {
          pointer = {
            id: event.id,
            x: event.x,
            y: event.y,
            startX: event.x,
            startY: event.y,
            startedAt: now(),
          };
        }
        return;
      }
      if (event.layout !== "touchpad") return;
      activePointers.set(event.id, { x: event.x, y: event.y });
      if (activePointers.size > 1) {
        navGesture = null;
        edgeGesture = null;
        startMulti();
      } else if (event.x <= edgeSize) {
        edgeGesture = { id: event.id, startX: event.x, startY: event.y };
      } else {
        navGesture = {
          id: event.id,
          startX: event.x,
          startY: event.y,
          x: event.x,
          y: event.y,
          moved: 0,
        };
      }
    },
    move(event: Point) {
      if (pointer) {
        if (pointer.id !== event.id) return;
        const dx = event.x - pointer.x;
        const dy = event.y - pointer.y;
        pointer.x = event.x;
        pointer.y = event.y;
        if (dx || dy) emit({ type: "pointer", dx, dy }, false);
        return;
      }
      if (activePointers.has(event.id))
        activePointers.set(event.id, { x: event.x, y: event.y });
      if (multiGesture) {
        const { x, y } = center();
        const dx = x - multiGesture.x;
        const dy = y - multiGesture.y;
        multiGesture.moved = Math.max(
          multiGesture.moved,
          Math.hypot(x - multiGesture.startX, y - multiGesture.startY),
        );
        if (Math.abs(dx) >= seekTravel && Math.abs(dx) > Math.abs(dy)) {
          emit({ type: "seek", delta: dx > 0 ? seekDelta : -seekDelta }, false);
          multiGesture.x = x;
          multiGesture.y = y;
        } else if (Math.abs(dy) >= seekTravel && Math.abs(dy) > Math.abs(dx)) {
          multiGesture.x = x;
          multiGesture.y = y;
        }
        return;
      }
      if (edgeGesture) {
        const dx = event.x - edgeGesture.startX;
        const dy = event.y - edgeGesture.startY;
        if (dx >= edgeTravel && dx > Math.abs(dy) * 1.5) {
          emit({ type: "key", key: "Escape" }, true);
          edgeGesture = null;
        }
        return;
      }
      if (!navGesture || navGesture.id !== event.id) return;
      const dx = event.x - navGesture.x;
      const dy = event.y - navGesture.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < navStep) return;
      const key =
        Math.abs(dx) >= Math.abs(dy)
          ? dx > 0
            ? "ArrowRight"
            : "ArrowLeft"
          : dy > 0
            ? "ArrowDown"
            : "ArrowUp";
      navGesture.x = event.x;
      navGesture.y = event.y;
      navGesture.moved += Math.max(Math.abs(dx), Math.abs(dy));
      emit({ type: "key", key }, false);
    },
    up(event: Point) {
      if (pointer && pointer.id === event.id) {
        const dx = event.x - pointer.x;
        const dy = event.y - pointer.y;
        pointer.x = event.x;
        pointer.y = event.y;
        if (dx || dy) emit({ type: "pointer", dx, dy }, false);
        const tap =
          Math.hypot(event.x - pointer.startX, event.y - pointer.startY) <
            tapDistance && now() - pointer.startedAt < tapMs;
        pointer = null;
        activePointers.delete(event.id);
        if (tap) emit({ type: "click" }, true);
        return;
      }
      activePointers.delete(event.id);
      if (multiGesture) {
        if (activePointers.size === 0) {
          const gesture = multiGesture;
          multiGesture = null;
          if (gesture.moved < tapMoved && now() - gesture.startedAt < tapMs)
            emit({ type: "playbackToggle" }, true);
        }
        return;
      }
      if (edgeGesture && edgeGesture.id === event.id) {
        const dx = event.x - edgeGesture.startX;
        const dy = event.y - edgeGesture.startY;
        edgeGesture = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < tapMoved)
          emit({ type: "key", key: "Enter" }, true);
        return;
      }
      if (!navGesture || navGesture.id !== event.id) return;
      const gesture = navGesture;
      navGesture = null;
      const distance = Math.max(
        Math.abs(event.x - gesture.startX),
        Math.abs(event.y - gesture.startY),
      );
      if (gesture.moved < navStep && distance < tapMoved)
        emit({ type: "key", key: "Enter" }, true);
    },
    cancel(id: number) {
      activePointers.delete(id);
      if (pointer && pointer.id === id) pointer = null;
      if (navGesture && navGesture.id === id) navGesture = null;
      if (edgeGesture && edgeGesture.id === id) edgeGesture = null;
      if (multiGesture && activePointers.size === 0) multiGesture = null;
    },
    reset() {
      activePointers.clear();
      pointer = null;
      navGesture = null;
      edgeGesture = null;
      multiGesture = null;
    },
  };
}
