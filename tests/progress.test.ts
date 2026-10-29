import { expect, it } from "vitest";
import { isWatched, latestProgress } from "../src/lib/progress";
import { catalog } from "./fixtures/catalog";
const entry = {
  key: "movie:1",
  media: catalog[0],
  seconds: 2,
  duration: 5,
  updatedAt: 1,
};
it("does not mistake short videos or unknown duration for completion", () => {
  expect(isWatched(entry)).toBe(false);
  expect(isWatched({ ...entry, seconds: 4.9 })).toBe(true);
  expect(isWatched({ ...entry, duration: 0 })).toBe(false);
});
it("explicit watched and unwatched overrides inferred completion", () => {
  expect(isWatched({ ...entry, watched: true })).toBe(true);
  expect(isWatched({ ...entry, seconds: 5, watched: false })).toBe(false);
});
it("selects the latest entry belonging to a title", () => {
  expect(
    latestProgress(entry.media, [entry, { ...entry, updatedAt: 2 }])?.updatedAt,
  ).toBe(2);
  expect(latestProgress({ ...entry.media, id: -1 }, [entry])).toBeUndefined();
});
