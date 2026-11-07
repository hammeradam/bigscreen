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

import { parseCastTarget } from "../src/lib/playerReturn";
it("preserves replacement movie and episode targets across a provider return", () => {
  expect(parseCastTarget("play:movie:550:0:0")).toMatchObject({
    type: "cast",
    action: "play",
    titleType: "movie",
    titleId: 550,
  });
  expect(parseCastTarget("play:tv:5:2:6")).toMatchObject({
    season: 2,
    episode: 6,
  });
  expect(parseCastTarget("open:tv:5:2:0")).toMatchObject({
    action: "open",
    season: 2,
  });
  for (const marker of [
    "play:tv:5:0:0",
    "play:movie:5:1:1",
    "play:movie:0:0:0",
    "eject:movie:5:0:0",
    "play:tv:5:1001:2",
  ])
    expect(parseCastTarget(marker)).toBeUndefined();
});

it("preserves explicit resume and restart choices across provider return", () => {
  expect(parseCastTarget("play:movie:550:0:0:restart")?.restart).toBe(true);
  expect(parseCastTarget("play:tv:5:2:6:resume")?.restart).toBe(false);
});
