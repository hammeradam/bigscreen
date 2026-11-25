import { afterEach, expect, it, vi } from "vitest";
import { ReminderRepository } from "../server/reminders/repository";
import { runReminderCheck } from "../server/reminders/worker";
const repos: ReminderRepository[] = [];
afterEach(() => repos.splice(0).forEach((r) => r.close()));
function setup() {
  const repo = new ReminderRepository(":memory:");
  repos.push(repo);
  return repo;
}
const schedule = {
  seriesId: 10,
  status: "Returning Series",
  episodes: [
    { id: 1, season: 1, number: 1, airDate: "2026-11-01" },
    { id: 2, season: 1, number: 2, airDate: "2026-11-08" },
    { id: 3, season: 1, number: 3, airDate: "2026-11-08" },
  ],
};
it("baselines existing episodes, catches up batch releases and deduplicates retries", async () => {
  const repo = setup();
  const token = repo.enroll("Europe/Budapest");
  repo.follow(token, 10, true, true, 1);
  await runReminderCheck(
    repo,
    async () => schedule,
    new Date("2026-11-07T12:00:00Z"),
  );
  expect(repo.inbox(token)).toEqual([]);
  await runReminderCheck(
    repo,
    async () => schedule,
    new Date("2026-11-09T12:00:00Z"),
  );
  expect(repo.inbox(token).map((x) => x.episodeId)).toEqual([2, 3]);
  await runReminderCheck(
    repo,
    async () => schedule,
    new Date("2026-11-10T12:00:00Z"),
  );
  expect(repo.inbox(token)).toHaveLength(2);
  repo.acknowledge(token, [2, 3]);
  await runReminderCheck(
    repo,
    async () => schedule,
    new Date("2026-11-11T12:00:00Z"),
  );
  expect(repo.inbox(token)).toEqual([]);
});
it("isolates households, rejects stale changes and revokes credentials", () => {
  const repo = setup();
  const a = repo.enroll("UTC");
  const b = repo.enroll("UTC");
  repo.follow(a, 10, true, true, 2);
  expect(() => repo.follow(a, 10, false, false, 1)).toThrow("Stale revision");
  expect(repo.inbox(b)).toEqual([]);
  repo.deleteHousehold(a);
  expect(() => repo.inbox(a)).toThrow("Unauthorized");
  expect(repo.inbox(b)).toEqual([]);
});
it("does not baseline failed fetches and unfollow prevents reminders", async () => {
  const repo = setup();
  const token = repo.enroll("UTC");
  repo.follow(token, 10, true, true, 1);
  await runReminderCheck(
    repo,
    async () => {
      throw Error("offline");
    },
    new Date("2026-11-07T12:00:00Z"),
  );
  await runReminderCheck(
    repo,
    async () => schedule,
    new Date("2026-11-09T12:00:00Z"),
  );
  expect(repo.inbox(token)).toEqual([]);
  repo.follow(token, 10, false, false, 2);
  await runReminderCheck(
    repo,
    async () => schedule,
    new Date("2026-11-12T12:00:00Z"),
  );
  expect(repo.inbox(token)).toEqual([]);
});
it("rejects invalid timezone and identifiers", () => {
  const repo = setup();
  expect(() => repo.enroll("not-a-zone")).toThrow();
  const token = repo.enroll("UTC");
  expect(() => repo.follow(token, -1, true, true, 1)).toThrow();
});
it("refreshes cached metadata after six hours even when hourly checks run", async () => {
  const repo = setup();
  const token = repo.enroll("UTC");
  repo.follow(token, 10, true, true, 1);
  let requests = 0;
  const fetcher = async () => {
    requests++;
    return schedule;
  };
  for (let hour = 0; hour <= 7; hour++)
    await runReminderCheck(
      repo,
      fetcher,
      new Date(`2026-11-07T${String(hour).padStart(2, "0")}:00:00Z`),
    );
  expect(requests).toBe(2);
});
it("does not commit a stale worker result after its lease expires", async () => {
  const repo = setup();
  const token = repo.enroll("UTC");
  repo.follow(token, 10, true, true, 1);
  let elapsed = 0;
  const result = await runReminderCheck(
    repo,
    async () => {
      elapsed = 360_000;
      return schedule;
    },
    new Date("2026-11-07T12:00:00Z"),
    () => elapsed,
  );
  expect(result.failed).toBe(1);
  expect(repo.inbox(token)).toEqual([]);
});
it("persists reminders and credentials across database reopen", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const directory = mkdtempSync(join(tmpdir(), "show-reminder-"));
  const path = join(directory, "db.sqlite");
  let repo = new ReminderRepository(path);
  try {
    const token = repo.enroll("UTC");
    repo.follow(token, 10, true, true, 1);
    await runReminderCheck(
      repo,
      async () => schedule,
      new Date("2026-11-07T12:00:00Z"),
    );
    await runReminderCheck(
      repo,
      async () => schedule,
      new Date("2026-11-09T12:00:00Z"),
    );
    repo.close();
    repo = new ReminderRepository(path);
    expect(repo.inbox(token)).toHaveLength(2);
    repo.acknowledge(token, [2]);
    repo.close();
    repo = new ReminderRepository(path);
    expect(repo.inbox(token).map((x) => x.episodeId)).toEqual([3]);
  } finally {
    repo.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
it("uses household calendar days across time zones and DST", async () => {
  const repo = setup();
  const east = repo.enroll("Europe/Budapest");
  const west = repo.enroll("America/New_York");
  repo.follow(east, 10, true, true, 1);
  repo.follow(west, 10, true, true, 1);
  const autumn = {
    seriesId: 10,
    status: "Returning Series",
    episodes: [{ id: 100, season: 1, number: 1, airDate: "2026-10-25" }],
  };
  await runReminderCheck(
    repo,
    async () => autumn,
    new Date("2026-10-24T12:00:00Z"),
  );
  await runReminderCheck(
    repo,
    async () => autumn,
    new Date("2026-10-24T23:30:00Z"),
  );
  expect(repo.inbox(east)).toHaveLength(1);
  expect(repo.inbox(west)).toHaveLength(0);
});

it("renews during a slow fetch and aborts on lost ownership", async () => {
  vi.useFakeTimers();
  const repo = setup();
  const token = repo.enroll("UTC");
  repo.follow(token, 10, true, true, 1);
  repo.follow(token, 11, true, true, 1);
  let signal: AbortSignal | undefined;
  let calls = 0;
  const start = Date.now();
  const run = runReminderCheck(
    repo,
    async (_id, active) => {
      calls++;
      signal = active;
      return new Promise((_, reject) =>
        active.addEventListener("abort", () => reject(active.reason), {
          once: true,
        }),
      );
    },
    new Date(start),
  );
  try {
    await vi.advanceTimersByTimeAsync(180000);
    expect(
      Number(repo.db.prepare("SELECT expires FROM leases").get()!.expires),
    ).toBeGreaterThan(start + 300000);
    repo.db.prepare("UPDATE leases SET owner='replacement'").run();
    await vi.advanceTimersByTimeAsync(60000);
    expect(signal?.aborted).toBe(true);
    expect((await run).failed).toBe(1);
    expect(calls).toBe(1);
    expect(repo.db.prepare("SELECT owner FROM leases").get()!.owner).toBe(
      "replacement",
    );
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
it("bounds a show fetch even when the fetch port ignores cancellation", async () => {
  vi.useFakeTimers();
  const repo = setup();
  repo.follow(repo.enroll("UTC"), 10, true, true, 1);
  const run = runReminderCheck(repo, async () => new Promise(() => {}));
  try {
    await vi.advanceTimersByTimeAsync(240000);
    expect(await run).toMatchObject({ failed: 1, checked: 0 });
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
