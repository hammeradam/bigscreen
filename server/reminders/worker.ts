import type { ShowSchedule } from "../../src/features/shows/progress.ts";
import type { ReminderRepository } from "./repository.ts";
export async function runReminderCheck(
  repo: ReminderRepository,
  fetchSchedule: (id: number, signal: AbortSignal) => Promise<ShowSchedule>,
  now = new Date(),
  clock: () => number = Date.now,
) {
  const started = clock();
  const current = () => new Date(now.getTime() + clock() - started);
  const owner = repo.acquire(now.getTime());
  if (!owner) return { checked: 0, failed: 0, skipped: true };
  let checked = 0,
    failed = 0,
    lost = false;
  let active: AbortController | undefined;
  const renewal = setInterval(() => {
    try {
      if (repo.renew(owner, current().getTime())) return;
    } catch {
      /* A failed renewal cannot guarantee exclusive ownership. */
    }
    lost = true;
    active?.abort(Error("Reminder lease lost"));
  }, 60000);
  try {
    for (const id of repo.seriesIds()) {
      if (lost || !repo.renew(owner, current().getTime())) break;
      const controller = new AbortController();
      active = controller;
      const timeout = setTimeout(
        () => controller.abort(Error("Show fetch timed out")),
        240000,
      );
      let cancel: () => void = () => {};
      try {
        const cached = repo.cached(id, current().getTime());
        const aborted = new Promise<never>((_, reject) => {
          cancel = () => reject(controller.signal.reason);
          controller.signal.addEventListener("abort", cancel, { once: true });
        });
        const snapshot =
          cached ??
          (await Promise.race([fetchSchedule(id, controller.signal), aborted]));
        if (lost || !repo.renew(owner, current().getTime())) {
          lost = true;
          throw Error("Reminder lease lost");
        }
        repo.apply(snapshot, current(), owner, !cached);
        checked++;
      } catch {
        failed++;
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener("abort", cancel);
        controller.abort();
        active = undefined;
      }
    }
    return { checked, failed, skipped: false };
  } finally {
    clearInterval(renewal);
    repo.release(owner);
  }
}
