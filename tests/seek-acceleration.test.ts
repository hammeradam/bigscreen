import { expect, it } from "vitest";
import { seekStep } from "../src/lib/seekAcceleration";
it("keeps taps precise and increases held seeks at one and three seconds", () => {
  expect(seekStep(0)).toBe(10);
  expect(seekStep(999)).toBe(10);
  expect(seekStep(1000)).toBe(20);
  expect(seekStep(2999)).toBe(20);
  expect(seekStep(3000)).toBe(40);
  expect(seekStep(60000)).toBe(40);
});
