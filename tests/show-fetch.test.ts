import { expect, it } from "vitest";
import { fetchShowSchedule } from "../src/features/shows/schedule";
it("loads every regular season with bounded concurrency and accepts null dates", async () => {
  let active = 0,
    max = 0;
  const result = await fetchShowSchedule(10, async (path) => {
    if (path === "/tv/10")
      return {
        status: "Returning Series",
        seasons: [
          { season_number: 0 },
          { season_number: 1 },
          { season_number: 2 },
        ],
      };
    active++;
    max = Math.max(max, active);
    await Promise.resolve();
    active--;
    return {
      episodes: [
        {
          id: path.endsWith("/1") ? 1 : 2,
          episode_number: 1,
          name: "Episode",
          air_date: null,
        },
      ],
    };
  });
  expect(result.episodes).toHaveLength(2);
  expect(result.episodes[0].airDate).toBeNull();
  expect(max).toBeLessThanOrEqual(2);
});
it("rejects partial or mismatched responses rather than committing a baseline", async () => {
  await expect(
    fetchShowSchedule(10, async (path) =>
      path === "/tv/10"
        ? { status: "Ended", seasons: [{ season_number: 1 }] }
        : { episodes: "bad" },
    ),
  ).rejects.toThrow();
});
