import { publishEpisodeHistory } from "./historyEvents";
import { z } from "zod";
import { open, all, read, retryQuota } from "./idb";
import { isWatched } from "../lib/progress";
import { decodeProgress } from "./decoders";
import { progressSchema } from "./schemas";
import {
  reminderInboxSchema,
  type ReminderInbox,
} from "../features/shows/reminderSchemas";
import { playbackKey, type Episode, type Media, type Progress } from "../types";
const followSchema = z.object({
  version: z.literal(1),
  seriesId: z.number().int().positive(),
  following: z.boolean(),
  remindersEnabled: z.boolean(),
  revision: z.number().int().positive(),
  followedAt: z.number().nonnegative(),
  serverState: z
    .object({
      revision: z.number().int().positive(),
      following: z.boolean(),
      remindersEnabled: z.boolean(),
    })
    .optional(),
});
const historySchema = z.object({
  key: z.string().regex(/^tv:\d+:\d+:\d+$/),
  watched: z.boolean(),
  updatedAt: z.number().nonnegative(),
});
export async function showFollows() {
  return (await all<unknown>("settings")).flatMap((value) => {
    const parsed = followSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
}
export async function setShowFollow(
  seriesId: number,
  following: boolean,
  remindersEnabled: boolean,
) {
  if (!Number.isSafeInteger(seriesId) || seriesId <= 0)
    throw new Error("Invalid series ID.");
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    const store = tx.objectStore("settings");
    const key = `show-follow:${seriesId}`;
    const request = store.get(key);
    request.onsuccess = () => {
      const parsed = followSchema.safeParse(request.result);
      const previous = parsed.success ? parsed.data : undefined;
      store.put(
        followSchema.parse({
          version: 1,
          seriesId,
          following,
          remindersEnabled: following && remindersEnabled,
          revision:
            Math.max(
              previous?.revision ?? 0,
              previous?.serverState?.revision ?? 0,
            ) + 1,
          followedAt: previous?.following ? previous.followedAt : Date.now(),
        }),
        key,
      );
    };
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export async function recordReminderConflict(
  seriesId: number,
  serverState: {
    revision: number;
    following: boolean;
    remindersEnabled: boolean;
  },
) {
  const db = await open();
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    const store = tx.objectStore("settings");
    const key = `show-follow:${seriesId}`;
    const request = store.get(key);
    let recorded = false;
    request.onsuccess = () => {
      const previous = followSchema.safeParse(request.result);
      if (
        previous.success &&
        serverState.revision >= previous.data.revision &&
        serverState.revision >= (previous.data.serverState?.revision ?? 0)
      ) {
        store.put({ ...previous.data, serverState }, key);
        recorded = true;
      }
    };
    tx.oncomplete = () => resolve(recorded);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export async function reconcileReminderConflicts() {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    const store = tx.objectStore("settings");
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const parsed = followSchema.safeParse(cursor.value);
      if (parsed.success && parsed.data.serverState) {
        const { serverState, ...local } = parsed.data;
        cursor.update(
          serverState.revision >= local.revision
            ? { ...local, ...serverState }
            : local,
        );
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
let historyMigration: Promise<unknown> | undefined;
function ensureEpisodeHistory() {
  return (historyMigration ??= migrateEpisodeHistory().catch((error) => {
    historyMigration = undefined;
    throw error;
  }));
}
export async function episodeHistory() {
  await ensureEpisodeHistory();
  return (await all<unknown>("settings")).flatMap((value) => {
    const parsed = historySchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
}
async function migrateEpisodeHistory() {
  const db = await open();
  return new Promise<z.infer<typeof historySchema>[]>((resolve, reject) => {
    const tx = db.transaction(["settings", "progress"], "readwrite");
    const settings = tx.objectStore("settings");
    const stored = settings.getAll();
    const progress = tx.objectStore("progress").getAll();
    let results: z.infer<typeof historySchema>[] = [];
    let ready = 0;
    const merge = () => {
      if (++ready !== 2) return;
      const records = new Map<string, z.infer<typeof historySchema>>();
      for (const value of stored.result) {
        const parsed = historySchema.safeParse(value);
        if (parsed.success) records.set(parsed.data.key, parsed.data);
      }
      for (const value of progress.result) {
        const entry = decodeProgress(value);
        if (
          entry?.media.type === "tv" &&
          entry.episode &&
          isWatched(entry) &&
          !records.has(entry.key)
        ) {
          const record = {
            key: entry.key,
            watched: true,
            updatedAt: entry.updatedAt,
          };
          records.set(entry.key, record);
          settings.put(record, `episode-history:${entry.key}`);
        }
      }
      results = [...records.values()];
    };
    stored.onsuccess = merge;
    progress.onsuccess = merge;
    tx.oncomplete = () => resolve(results);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export async function setProgress(value: Progress) {
  const entry = progressSchema.parse(value);
  const db = await open();
  return retryQuota(
    () =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["progress", "settings"], "readwrite");
        tx.objectStore("progress").put(entry, entry.key);
        let changed = false;
        if (
          entry.media.type === "tv" &&
          entry.episode &&
          (isWatched(entry) || (!entry.provider && entry.watched !== undefined))
        ) {
          const store = tx.objectStore("settings");
          const key = `episode-history:${entry.key}`;
          const previous = store.get(key);
          previous.onsuccess = () => {
            const watched = isWatched(entry);
            changed = previous.result?.watched !== watched;
            if (changed)
              store.put(
                { key: entry.key, watched, updatedAt: entry.updatedAt },
                key,
              );
          };
        }
        tx.oncomplete = () => {
          if (changed) publishEpisodeHistory();
          resolve();
        };
        tx.onerror = tx.onabort = () => reject(tx.error);
      }),
  );
}
export async function reminderAcknowledgements(): Promise<number[]> {
  const parsed = z
    .array(z.number().int().positive())
    .safeParse(await read("settings", "reminder-acks"));
  return parsed.success ? parsed.data : [];
}
export async function updateReminderAcknowledgements(
  ids: number[],
  remove = false,
) {
  z.array(z.number().int().positive()).parse(ids);
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    const store = tx.objectStore("settings");
    const req = store.get("reminder-acks");
    req.onsuccess = () => {
      const parsed = z.array(z.number().int().positive()).safeParse(req.result);
      const previous = parsed.success ? parsed.data : [];
      store.put(
        remove
          ? previous.filter((id) => !ids.includes(id))
          : [...new Set([...previous, ...ids])],
        "reminder-acks",
      );
    };
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
export async function reminderInbox(): Promise<ReminderInbox> {
  const parsed = reminderInboxSchema.safeParse(
    await read("settings", "reminder-inbox"),
  );
  return parsed.success ? parsed.data : { items: [], updatedAt: 0 };
}
const progressSnapshotSchema = z.object({
  key: z.string(),
  progress: progressSchema.nullable(),
  history: historySchema.nullable(),
});
export type ProgressSnapshot = z.infer<typeof progressSnapshotSchema>;

export async function watchEpisodeProgress(value: Progress) {
  const entry = progressSchema.parse(value);
  if (entry.media.type !== "tv" || !entry.episode)
    throw new Error("Choose a TV episode.");
  await ensureEpisodeHistory();
  const db = await open();
  return retryQuota(
    () =>
      new Promise<{ entry: Progress; snapshot: ProgressSnapshot }>(
        (resolve, reject) => {
          const tx = db.transaction(["settings", "progress"], "readwrite");
          const settings = tx.objectStore("settings");
          const progress = tx.objectStore("progress");
          const historyKey = `episode-history:${entry.key}`;
          const previousProgress = progress.get(entry.key);
          const previousHistory = settings.get(historyKey);
          let updated: Progress;
          let snapshot: ProgressSnapshot;
          // Both reads run in request order in this transaction. Snapshot
          // the stored pair even if the shelf still shows an older sample.
          previousHistory.onsuccess = () => {
            const prior = decodeProgress(previousProgress.result) ?? null;
            const parsedHistory = historySchema.safeParse(
              previousHistory.result,
            );
            const history = parsedHistory.success ? parsedHistory.data : null;
            snapshot = { key: entry.key, progress: prior, history };
            updated = {
              ...(prior ?? entry),
              watched: true,
              updatedAt: Date.now(),
            };
            progress.put(updated, entry.key);
            if (!history?.watched) {
              settings.put(
                { key: entry.key, watched: true, updatedAt: updated.updatedAt },
                historyKey,
              );
            }
          };
          tx.oncomplete = () => {
            if (!snapshot.history?.watched) publishEpisodeHistory();
            resolve({ entry: updated, snapshot });
          };
          tx.onerror = tx.onabort = () => reject(tx.error);
        },
      ),
  );
}
export async function setSeasonWatched(
  media: Media,
  episodes: Episode[],
  watched: boolean,
) {
  if (
    media.type !== "tv" ||
    episodes.length === 0 ||
    episodes.some((e) => e.season !== episodes[0].season)
  )
    throw Error("Choose one TV season.");
  const validated = episodes.map((episode) =>
    progressSchema.parse({
      key: playbackKey(media, episode),
      media,
      episode,
      seconds: 0,
      duration: (episode.runtime ?? 0) * 60,
      updatedAt: Date.now(),
      watched,
    }),
  );
  await ensureEpisodeHistory();
  const db = await open();
  return new Promise<ProgressSnapshot[]>((resolve, reject) => {
    const tx = db.transaction(["settings", "progress"], "readwrite");
    const settings = tx.objectStore("settings");
    const progress = tx.objectStore("progress");
    const histories = settings.getAll();
    const entries = progress.getAll();
    let ready = 0;
    const undo: ProgressSnapshot[] = [];
    const apply = () => {
      if (++ready !== 2) return;
      for (const entry of validated) {
        const prior =
          entries.result
            .map(decodeProgress)
            .find((p) => p?.key === entry.key) ?? null;
        const previousHistory = histories.result
          .map((v) => historySchema.safeParse(v))
          .find((v) => v.success && v.data.key === entry.key);
        undo.push({
          key: entry.key,
          progress: prior,
          history: previousHistory?.success ? previousHistory.data : null,
        });
        progress.put(
          {
            ...prior,
            ...entry,
            seconds: prior?.seconds ?? 0,
            duration: prior?.duration ?? entry.duration,
          },
          entry.key,
        );
        settings.put(
          { key: entry.key, watched, updatedAt: entry.updatedAt },
          `episode-history:${entry.key}`,
        );
      }
    };
    histories.onsuccess = apply;
    entries.onsuccess = apply;
    tx.oncomplete = () => {
      publishEpisodeHistory();
      resolve(undo);
    };
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export async function restoreProgressSnapshots(value: ProgressSnapshot[]) {
  const entries = z.array(progressSnapshotSchema).parse(value);
  const db = await open();
  return retryQuota(
    () =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["settings", "progress"], "readwrite");
        const progress = tx.objectStore("progress");
        const settings = tx.objectStore("settings");
        for (const entry of entries) {
          if (entry.progress) progress.put(entry.progress, entry.key);
          else progress.delete(entry.key);
          if (entry.history)
            settings.put(entry.history, `episode-history:${entry.key}`);
          else settings.delete(`episode-history:${entry.key}`);
        }
        tx.oncomplete = () => {
          publishEpisodeHistory();
          resolve();
        };
        tx.onerror = tx.onabort = () => reject(tx.error);
      }),
  );
}
