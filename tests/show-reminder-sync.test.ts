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
