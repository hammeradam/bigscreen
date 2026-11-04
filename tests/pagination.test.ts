import { expect, it } from "vitest";
import { shouldPrefetch } from "../src/features/catalog/pagination";

it("prefetches on the penultimate row with a partial final row", () => {
  // 20 titles in 6 columns: rows start at 0, 6, 12 and 18.
  expect(shouldPrefetch(11, 20, 6)).toBe(false);
  expect(shouldPrefetch(12, 20, 6)).toBe(true);
  expect(shouldPrefetch(17, 20, 6)).toBe(true);
  expect(shouldPrefetch(18, 20, 6)).toBe(true);
});

it("prefetches on the penultimate row when rows divide evenly", () => {
  // 18 titles in 6 columns: rows start at 0, 6 and 12.
  expect(shouldPrefetch(5, 18, 6)).toBe(false);
  expect(shouldPrefetch(6, 18, 6)).toBe(true);
});

it("prefetches immediately when one row is all that is loaded", () => {
  expect(shouldPrefetch(0, 1, 6)).toBe(true);
  expect(shouldPrefetch(5, 6, 6)).toBe(true);
});

it("ignores indices outside the loaded set", () => {
  expect(shouldPrefetch(-1, 20, 6)).toBe(false);
  expect(shouldPrefetch(20, 20, 6)).toBe(false);
});

it("does nothing without a usable column count", () => {
  expect(shouldPrefetch(0, 20, 0)).toBe(false);
  expect(shouldPrefetch(0, 0, 6)).toBe(false);
});
