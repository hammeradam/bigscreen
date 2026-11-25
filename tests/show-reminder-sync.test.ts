import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { storage } from "../src/lib/storage";
import {
  syncShowReminders,
  dismissShowReminder,
} from "../src/features/shows/reminderSync";
it("persists dismissals offline and retries them before publishing a refreshed inbox", async () => {
  const item = {
    seriesId: 10,
    episodeId: 99,
    season: 1,
    episode: 2,
    airDate: "2026-11-07",
  };
  await storage.setReminderInbox({ items: [item], updatedAt: 1 });
  await dismissShowReminder(99);
  expect((await storage.reminderInbox()).items).toEqual([]);
  expect(await storage.reminderAcknowledgements()).toEqual([99]);
  const routes: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    routes.push(String(input));
    return Response.json(
      String(input).endsWith("/sync") ? { items: [item] } : { ok: true },
    );
  };
  const inbox = await syncShowReminders(fetcher);
  expect(routes).toEqual(["/tv/reminders/sync", "/tv/reminders/ack"]);
  expect(inbox.items).toEqual([]);
  expect(await storage.reminderAcknowledgements()).toEqual([]);
});
it("keeps cached inbox and pending acknowledgements on service failure", async () => {
  await dismissShowReminder(100);
  await expect(
    syncShowReminders(async () => {
      throw Error("offline");
    }),
  ).rejects.toThrow("offline");
  expect(await storage.reminderAcknowledgements()).toEqual([100]);
});
it("filters cached reminders against offline follow and watched changes", async () => {
  await storage.setShowFollow(11, true, true);
  await storage.setReminderInbox({
    items: [
      {
        seriesId: 11,
        episodeId: 101,
        season: 1,
        episode: 1,
        airDate: "2026-11-07",
      },
    ],
    updatedAt: 1,
  });
  await storage.setShowFollow(11, false, false);
  const { visibleReminderInbox } =
    await import("../src/features/shows/reminderSync");
  expect(
    (await visibleReminderInbox(await storage.reminderInbox())).items,
  ).toEqual([]);
});
it("batches long follow histories and acknowledgements within request limits", async () => {
  for (let id = 1000; id < 1501; id++)
    await storage.setShowFollow(id, false, false);
  await storage.updateReminderAcknowledgements(
    Array.from({ length: 501 }, (_, i) => i + 2000),
  );
  const sizes: number[] = [];
  await syncShowReminders(async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    const count = (body.follows ?? body.episodeIds).length;
    sizes.push(count);
    expect(count).toBeLessThanOrEqual(200);
    return Response.json({ items: [] });
  });
  expect(sizes.length).toBeGreaterThanOrEqual(6);
});
it("records conflicts without overwriting newer local intent and advances only an explicit edit", async () => {
  await storage.setShowFollow(31, true, true);
  await expect(
    syncShowReminders(async () =>
      Response.json({
        items: [],
        outcomes: [
          {
            seriesId: 31,
            status: "ignored",
            following: false,
            remindersEnabled: false,
            clientRevision: 10,
          },
        ],
      }),
    ),
  ).rejects.toThrow("changed on another device");
  let follow = (await storage.showFollows()).find((f) => f.seriesId === 31)!;
  expect(follow.following).toBe(true);
  expect(follow.revision).toBe(1);
  await storage.setShowFollow(31, true, true);
  follow = (await storage.showFollows()).find((f) => f.seriesId === 31)!;
  expect(follow.revision).toBe(11);
});
it("reconciliation does not overwrite an edit made while sync was in flight", async () => {
  await storage.setShowFollow(32, true, true);
  let edited = false;
  await expect(
    syncShowReminders(async () => {
      if (!edited) {
        edited = true;
        await storage.setShowFollow(32, false, false);
      }
      return Response.json({
        items: [],
        outcomes: [
          {
            seriesId: 32,
            status: "conflict",
            following: true,
            remindersEnabled: true,
            clientRevision: 10,
          },
        ],
      });
    }),
  ).rejects.toThrow("changed on another device");
  expect(
    (await storage.showFollows()).find((f) => f.seriesId === 32),
  ).toMatchObject({ following: false, revision: 2 });
});
it("explicit reconciliation adopts server settings without generating a new revision", async () => {
  await storage.setShowFollow(33, true, true);
  await storage.recordReminderConflict(33, {
    revision: 8,
    following: false,
    remindersEnabled: false,
  });
  await storage.reconcileReminderConflicts();
  expect(
    (await storage.showFollows()).find((f) => f.seriesId === 33),
  ).toMatchObject({ following: false, remindersEnabled: false, revision: 8 });
});
it("ignores a conflict superseded by a newer local edit", async () => {
  await storage.setShowFollow(34, true, true);
  let edited = false;
  await syncShowReminders(async (_input, init) => {
    const { follows } = JSON.parse(String(init?.body));
    if (!follows.some((follow: { seriesId: number }) => follow.seriesId === 34))
      return Response.json({ items: [] });
    if (!edited) {
      edited = true;
      await storage.setShowFollow(34, false, false);
    }
    return Response.json({
      items: [],
      outcomes: [
        {
          seriesId: 34,
          status: "conflict",
          clientRevision: 1,
          following: true,
          remindersEnabled: false,
        },
      ],
    });
  });
  await storage.reconcileReminderConflicts();
  expect(
    (await storage.showFollows()).find((f) => f.seriesId === 34),
  ).toMatchObject({ following: false, revision: 2 });
});
