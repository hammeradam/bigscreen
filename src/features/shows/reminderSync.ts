import { z } from "zod";
import { storage } from "../../lib/storage";
import { reminderItemSchema, type ReminderInbox } from "./reminderSchemas";
export async function reminderRequest(
  path: string,
  body?: unknown,
  fetcher: typeof fetch = fetch,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetcher(`/tv/reminders/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "X-CineSphere-TV": "1", "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
    if (!response.ok) throw Error("The reminder service could not be reached.");
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
export class ReminderConflictError extends Error {
  constructor() {
    super(
      "Show reminders changed on another device. Use the server settings or change the show's reminder setting to keep your choice.",
    );
  }
}
const outcomeSchema = z.object({
  seriesId: z.number().int().positive(),
  status: z.enum(["applied", "ignored", "conflict"]),
  following: z.boolean(),
  remindersEnabled: z.boolean(),
  clientRevision: z.number().int().positive(),
});
let syncing:
  Promise<Awaited<ReturnType<typeof storage.reminderInbox>>> | undefined;
export function syncShowReminders(fetcher: typeof fetch = fetch) {
  if (syncing) return syncing;
  syncing = (async () => {
    const follows = await storage.showFollows();
    let data: {
      items: ReminderInbox["items"];
      outcomes?: z.infer<typeof outcomeSchema>[];
    } = { items: [] };
    let conflict = false;
    for (let offset = 0; offset < Math.max(1, follows.length); offset += 200) {
      data = z
        .object({
          items: z.array(reminderItemSchema),
          outcomes: z.array(outcomeSchema).optional(),
        })
        .parse(
          await reminderRequest(
            "sync",
            {
              follows: follows.slice(offset, offset + 200).map((f) => ({
                seriesId: f.seriesId,
                following: f.following,
                remindersEnabled: f.remindersEnabled,
                clientRevision: f.revision,
              })),
            },
            fetcher,
          ),
        );
      for (const outcome of data.outcomes ?? []) {
        if (outcome.status === "applied") continue;
        const recorded = await storage.recordReminderConflict(
          outcome.seriesId,
          {
            revision: outcome.clientRevision,
            following: outcome.following,
            remindersEnabled: outcome.remindersEnabled,
          },
        );
        conflict ||= recorded;
      }
    }
    const acknowledgements = await storage.reminderAcknowledgements();
    for (let offset = 0; offset < acknowledgements.length; offset += 200)
      await reminderRequest(
        "ack",
        { episodeIds: acknowledgements.slice(offset, offset + 200) },
        fetcher,
      );
    const inbox = await visibleReminderInbox({
      items: data.items,
      updatedAt: Date.now(),
    });
    await storage.setReminderInbox(inbox);
    await storage.updateReminderAcknowledgements(acknowledgements, true);
    if (conflict) throw new ReminderConflictError();
    return inbox;
  })().finally(() => {
    syncing = undefined;
  });
  return syncing;
}
export async function dismissShowReminder(episodeId: number) {
  await storage.updateReminderAcknowledgements([episodeId]);
  const inbox = await storage.reminderInbox();
  await storage.setReminderInbox({
    ...inbox,
    items: inbox.items.filter((item) => item.episodeId !== episodeId),
  });
}

export async function visibleReminderInbox(
  inbox: ReminderInbox,
): Promise<ReminderInbox> {
  const [history, follows, pending] = await Promise.all([
    storage.episodeHistory(),
    storage.showFollows(),
    storage.reminderAcknowledgements(),
  ]);
  const watched = new Set(history.filter((e) => e.watched).map((e) => e.key));
  const active = new Set(
    follows
      .filter((f) => f.following && f.remindersEnabled)
      .map((f) => f.seriesId),
  );
  return {
    ...inbox,
    items: inbox.items.filter(
      (item) =>
        active.has(item.seriesId) &&
        !pending.includes(item.episodeId) &&
        !watched.has(`tv:${item.seriesId}:${item.season}:${item.episode}`),
    ),
  };
}
