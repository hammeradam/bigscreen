import { describe, expect, it } from "vitest";
import {
  clampSeek,
  describeTime,
  formatTime,
  seekDisplay,
} from "../src/phone/core/playback";

describe("playback helpers", () => {
  it("formats short clips and long films with readable clocks", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(90)).toBe("1:30");
    expect(formatTime(5400)).toBe("1:30:00");
    expect(formatTime(3601)).toBe("1:00:01");
  });

  it("describes playback durations in spoken units", () => {
    expect(describeTime(0)).toBe("0 seconds");
    expect(describeTime(61)).toBe("1 minute, 1 second");
    expect(describeTime(5400)).toBe("1 hour, 30 minutes");
    expect(describeTime(9960)).toBe("2 hours, 46 minutes");
    expect(describeTime(-1)).toBe("0 seconds");
    expect(formatTime(Number.NaN)).toBe("0:00");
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
