import { describe, expect, it } from "vitest";
import { createGestures, type GestureAction } from "../src/phone/core/gestures";

function fixture() {
  const actions: Array<{ action: GestureAction; haptic: boolean }> = [];
  let now = 1000;
  const gestures = createGestures({
    now: () => now,
    onAction: (action, haptic) => actions.push({ action, haptic }),
  });
  return {
    gestures,
    actions,
    advance: (ms: number) => (now += ms),
    kinds: () => actions.map((entry) => entry.action.type),
  };
}

const provider = { mode: "provider" as const, layout: "touchpad" as const };
const touchpad = { mode: "app" as const, layout: "touchpad" as const };

describe("gestures", () => {
  it("clicks a provider tap under 10 px and 500 ms", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 100, y: 300, ...provider });
    f.advance(200);
    f.gestures.up({ id: 1, x: 105, y: 305 });
    expect(f.actions).toEqual([
      { action: { type: "pointer", dx: 5, dy: 5 }, haptic: false },
      { action: { type: "click" }, haptic: true },
    ]);
  });

  it("does not click when a provider tap drifts 12 px", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 100, y: 300, ...provider });
    f.gestures.move({ id: 1, x: 112, y: 300 });
    f.gestures.up({ id: 1, x: 112, y: 300 });
    expect(f.kinds()).toContain("pointer");
    expect(f.kinds()).not.toContain("click");
  });

  it("emits pointer deltas for a provider drag", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 100, y: 300, ...provider });
    f.gestures.move({ id: 1, x: 130, y: 310 });
    f.gestures.move({ id: 1, x: 200, y: 310 });
    expect(
      f.actions.filter((entry) => entry.action.type === "pointer"),
    ).toEqual([
      { action: { type: "pointer", dx: 30, dy: 10 }, haptic: false },
      { action: { type: "pointer", dx: 70, dy: 0 }, haptic: false },
    ]);
  });

  it("switches a provider drag to seek after a second finger", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 100, y: 300, ...provider });
    f.gestures.down({ id: 2, x: 140, y: 300, ...provider });
    f.gestures.move({ id: 1, x: 180, y: 300 });
    f.gestures.move({ id: 2, x: 220, y: 300 });
    expect(f.actions.filter((entry) => entry.action.type === "seek")).toEqual([
      { action: { type: "seek", delta: 10 }, haptic: false },
    ]);
    expect(f.kinds()).not.toContain("pointer");
  });

  it("steps navigation every 40 px on the touchpad", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 100, y: 300, ...touchpad });
    f.gestures.move({ id: 1, x: 141, y: 300 });
    f.gestures.move({ id: 1, x: 160, y: 300 });
    f.gestures.move({ id: 1, x: 185, y: 300 });
    expect(f.actions).toEqual([
      { action: { type: "key", key: "ArrowRight" }, haptic: false },
      { action: { type: "key", key: "ArrowRight" }, haptic: false },
    ]);
  });

  it("sends Escape for an edge swipe of 60 px", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 10, y: 300, ...touchpad });
    f.gestures.move({ id: 1, x: 80, y: 300 });
    f.gestures.up({ id: 1, x: 80, y: 300 });
    expect(f.actions).toEqual([
      { action: { type: "key", key: "Escape" }, haptic: true },
    ]);
  });

  it("cancels a navigation swipe when a second finger lands", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 100, y: 300, ...touchpad });
    f.gestures.move({ id: 1, x: 160, y: 300 });
    f.gestures.down({ id: 2, x: 180, y: 300, ...touchpad });
    f.gestures.move({ id: 1, x: 220, y: 300 });
    expect(f.actions.filter((entry) => entry.action.type === "key")).toEqual([
      { action: { type: "key", key: "ArrowRight" }, haptic: false },
    ]);
  });

  it("toggles playback on a still two-finger tap under 500 ms", () => {
    const f = fixture();
    f.gestures.down({ id: 1, x: 100, y: 300, ...touchpad });
    f.gestures.down({ id: 2, x: 140, y: 300, ...touchpad });
    f.advance(120);
    f.gestures.up({ id: 1, x: 100, y: 300 });
    f.gestures.up({ id: 2, x: 140, y: 300 });
    expect(f.actions).toEqual([
      { action: { type: "playbackToggle" }, haptic: true },
    ]);
  });
});
