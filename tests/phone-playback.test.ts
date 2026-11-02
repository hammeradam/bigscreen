import { describe, expect, it } from "vitest";
import { clampSeek, formatTime, seekDisplay } from "../src/phone/core/playback";

describe("playback helpers", () => {
  it("formats like the current page", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(90)).toBe("1:30");
    expect(formatTime(5400)).toBe("90:00");
  });

  it("clamps a position into the media", () => {
    expect(clampSeek(150, 120)).toBe(120);
    expect(clampSeek(-1, 120)).toBe(0);
    expect(clampSeek(42, 0)).toBe(0);
    expect(clampSeek(42.9, 120)).toBe(42);
  });

  it("holds a pending seek while the TV catches up", () => {
    const pending = { position: 90, at: 1000 };
    expect(
      seekDisplay({
        time: 30,
        duration: 120,
        dragging: false,
        pending,
        now: 1500,
      }),
    ).toEqual({ value: 90, pending });
  });

  it("drops a pending seek after the hold expires", () => {
    expect(
      seekDisplay({
        time: 30,
        duration: 120,
        dragging: false,
        pending: { position: 90, at: 1000 },
        now: 2600,
      }),
    ).toEqual({ value: 30, pending: null });
  });

  it("shows the polled time once it agrees with the pending seek", () => {
    expect(
      seekDisplay({
        time: 89,
        duration: 120,
        dragging: false,
        pending: { position: 90, at: 1000 },
        now: 1200,
      }),
    ).toEqual({ value: 89, pending: null });
  });
});
