import { z } from "zod";
import type { ShowSchedule } from "./progress.ts";
const id = z.number().int().positive();
const series = z.object({
  name: z.string().optional(),
  status: z.string().nullish(),
  seasons: z.array(z.object({ season_number: z.number().int().nonnegative() })),
});
const season = z.object({
  episodes: z.array(
    z.object({
      id,
      episode_number: id,
      name: z.string(),
      air_date: z.string().nullish(),
    }),
  ),
});
export async function fetchShowSchedule(
  seriesId: number,
  get: (path: string, signal?: AbortSignal) => Promise<unknown>,
  signal?: AbortSignal,
): Promise<ShowSchedule> {
  id.parse(seriesId);
  signal?.throwIfAborted();
  const details = series.parse(await get(`/tv/${seriesId}`, signal));
  const numbers = [
    ...new Set(
      details.seasons.map((s) => s.season_number).filter((n) => n > 0),
    ),
  ];
  const episodes: ShowSchedule["episodes"] = [];
  await Promise.all(
    [0, 1].map(async () => {
      while (numbers.length) {
        signal?.throwIfAborted();
        const number = numbers.shift()!;
        const data = season.parse(
          await get(`/tv/${seriesId}/season/${number}`, signal),
        );
        episodes.push(
          ...data.episodes.map((e) => ({
            id: e.id,
            season: number,
            number: e.episode_number,
            airDate: e.air_date,
          })),
        );
      }
    }),
  );
  signal?.throwIfAborted();
  episodes.sort((a, b) => a.season - b.season || a.number - b.number);
  return {
    seriesId,
    title: details.name,
    status: details.status ?? "",
    episodes,
  };
}
