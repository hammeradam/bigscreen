import { expect, it } from "vitest";
import { parseNextTarget } from "../src/lib/playerReturn";
it("parses a tv next marker", () => {
  expect(parseNextTarget("tv:100088:2:6")).toEqual({
    id: 100088,
    season: 2,
    episode: 6,
  });
});
it("rejects malformed or foreign markers", () => {
  expect(parseNextTarget(null)).toBeNull();
  expect(parseNextTarget("movie:1:1:1")).toBeNull();
  expect(parseNextTarget("tv:0:2:6")).toBeNull();
  expect(parseNextTarget("tv:100088:0:6")).toBeNull();
  expect(parseNextTarget("tv:100088:2")).toBeNull();
  expect(parseNextTarget("tv:100088:2:1001")).toBeNull();
  expect(parseNextTarget("tv:100088:1001:1")).toBeNull();
  expect(parseNextTarget("tv:1000000001:1:1")).toBeNull();
  expect(parseNextTarget("tv:100088:2:6x")).toBeNull();
});
