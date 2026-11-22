import { expect, it } from "vitest";
import { seekDistance } from "../src/lib/seekAcceleration";

it("keeps short taps at ten seconds", () => {
  expect(seekDistance(0)).toBe(10);
  expect(seekDistance(399)).toBe(10);
  expect(seekDistance(400)).toBe(10);
});

it("accelerates continuously to six times the old maximum speed", () => {
  expect(seekDistance(1200)).toBeCloseTo(86.8);
  expect(seekDistance(4400)).toBe(1290);
  expect(seekDistance(5400) - seekDistance(4400)).toBe(600);
  expect(seekDistance(60000)).toBe(34650);
});

it("does not lose distance when preview frames are delayed", () => {
  let sampledDistance = seekDistance(0);
  const frames = [0, 16, 40, 700, 1900, 5400];
  for (let i = 1; i < frames.length; i++) {
    sampledDistance += seekDistance(frames[i]) - seekDistance(frames[i - 1]);
  }
  expect(sampledDistance).toBe(seekDistance(5400));
  expect(seekDistance(4400.001) - seekDistance(4399.999)).toBeCloseTo(0.0012);
});
