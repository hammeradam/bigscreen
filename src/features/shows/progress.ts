export interface ScheduledEpisode {
  id: number;
  season: number;
  number: number;
  airDate?: string | null;
}
export interface ShowSchedule {
  title?: string;
  seriesId: number;
  status: string;
  episodes: ScheduledEpisode[];
}
export function validAirDate(
  value: string | null | undefined,
): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
export function deriveShowProgress(
  snapshot: ShowSchedule,
  watchedKeys: ReadonlySet<string>,
  today: string,
) {
  if (!validAirDate(today)) throw new Error("Invalid calendar date.");
  const remaining = snapshot.episodes
    .filter(
      (e) =>
        e.season > 0 &&
        !watchedKeys.has(`tv:${snapshot.seriesId}:${e.season}:${e.number}`),
    )
    .sort((a, b) => a.season - b.season || a.number - b.number);
  const aired = remaining.filter(
    (e) => validAirDate(e.airDate) && e.airDate <= today,
  );
  const upcoming = remaining
    .filter((e) => validAirDate(e.airDate) && e.airDate > today)
    .sort(
      (a, b) =>
        a.airDate!.localeCompare(b.airDate!) ||
        a.season - b.season ||
        a.number - b.number,
    )[0];
  return {
    next: aired[0] ?? null,
    airedUnwatched: aired.length,
    upcoming: upcoming ?? null,
    state: aired.length
      ? "watching"
      : upcoming
        ? "upcoming"
        : remaining.some((e) => !validAirDate(e.airDate))
          ? "date-unknown"
          : ["Ended", "Canceled"].includes(snapshot.status)
            ? "ended"
            : "caught-up",
  };
}
