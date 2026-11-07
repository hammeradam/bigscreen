import { expect, it } from "vitest";
import { deriveShowProgress } from "../src/features/shows/progress";
const episodes = [
  { id: 1, season: 0, number: 1, airDate: "2026-01-01" },
  { id: 2, season: 1, number: 1, airDate: "2026-11-01" },
  { id: 3, season: 1, number: 2, airDate: "2026-11-07" },
  { id: 4, season: 2, number: 1, airDate: "2026-11-14" },
  { id: 5, season: 2, number: 2, airDate: "2026-02-30" },
];
it("finds earliest aired unwatched episode across seasons and excludes specials and invalid dates", () => {
  expect(
    deriveShowProgress(
      { seriesId: 10, status: "Returning Series", episodes },
      new Set(["tv:10:1:1"]),
      "2026-11-07",
    ),
  ).toMatchObject({
    next: { id: 3 },
    airedUnwatched: 1,
    upcoming: { id: 4 },
    state: "watching",
  });
});
it("distinguishes caught up from ended without guessing unknown air dates", () => {
  const snapshot = {
    seriesId: 10,
    status: "Returning Series",
    episodes: [{ id: 1, season: 1, number: 1, airDate: null }],
  };
  expect(deriveShowProgress(snapshot, new Set(), "2026-11-07").state).toBe(
    "date-unknown",
  );
  expect(
    deriveShowProgress({ ...snapshot, episodes: [] }, new Set(), "2026-11-07")
      .state,
  ).toBe("caught-up");
  expect(
    deriveShowProgress(
      { ...snapshot, status: "Ended", episodes: [] },
      new Set(),
      "2026-11-07",
    ).state,
  ).toBe("ended");
});
