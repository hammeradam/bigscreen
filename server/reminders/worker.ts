import type { ShowSchedule } from "../../src/features/shows/progress.ts";
import type { ReminderRepository } from "./repository.ts";
export async function runReminderCheck(
  repo: ReminderRepository,
  fetchSchedule: (id: number) => Promise<ShowSchedule>,
  now = new Date(),
  clock: () => number = Date.now,
) {
  const started = clock();
  const current = () => new Date(now.getTime() + clock() - started);
  const owner = repo.acquire(now.getTime());
  if (!owner) return { checked: 0, failed: 0, skipped: true };
  let checked = 0,
    failed = 0;
  try {
    for (const id of repo.seriesIds()) {
      try {
        const cached = repo.cached(id, current().getTime());
        const snapshot = cached ?? (await fetchSchedule(id));
        repo.apply(snapshot, current(), owner, !cached);
        repo.renew(owner, current().getTime());
        checked++;
      } catch {
        failed++;
      }
    }
    return { checked, failed, skipped: false };
  } finally {
    repo.release(owner);
  }
}
