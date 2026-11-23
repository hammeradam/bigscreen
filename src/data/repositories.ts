import { publishEpisodeHistory } from "./historyEvents";
import {
  subtitlePreferenceSchema,
  subtitleTitleKeySchema,
  type SubtitlePreference,
} from "../lib/subtitlePreferences";
import {
  savedSubtitleSchema,
  savedSubtitleStorageKey,
  type SavedSubtitle,
} from "../lib/savedSubtitle";
import {
  reminderInboxSchema,
  type ReminderInbox,
} from "../features/shows/reminderSchemas";
import { isWatched } from "../lib/progress";
import { z } from "zod";
import {
  type Episode,
  playbackKey,
  type Preferences,
  type Progress,
  type Media,
  type Source,
  mediaKey,
} from "../types";
import {
  decodePreferences,
  decodeMedia,
  decodeProgress,
  decodeSource,
} from "./decoders";
import {
  cacheEnvelopeSchema,
  mediaSchema,
  progressSchema,
  sourceSchema,
} from "./schemas";
const stores = ["settings", "saved", "progress", "sources", "cache"] as const;
type Store = (typeof stores)[number];
let connection: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open("cinesphere", 1);
      request.onupgradeneeded = () => {
        for (const store of stores)
          if (!request.result.objectStoreNames.contains(store))
            request.result.createObjectStore(store);
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          connection = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => {
        connection = undefined;
        reject(request.error || new Error("Could not open IndexedDB."));
      };
      request.onblocked = () => {
        connection = undefined;
        reject(
          new Error("Close other CineSphere tabs to update local storage."),
        );
      };
    });
  return connection;
}
async function read<T>(store: Store, key: IDBValidKey): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function rawWrite<T>(
  store: Store,
  key: IDBValidKey,
  value: T,
  remove = false,
): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    if (remove) tx.objectStore(store).delete(key);
    else tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () =>
      reject(tx.error || new Error("Local storage write was cancelled."));
  });
}
async function all<T>(store: Store): Promise<T[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const snapshotKey = "catalog-query-client";
function newScope() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}
const isScope = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
async function clearDisposable() {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("cache", "readwrite");
    tx.objectStore("cache").clear();
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
async function retryQuota<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (
      !error ||
      typeof error !== "object" ||
      !("name" in error) ||
      error.name !== "QuotaExceededError"
    )
      throw error;
    await clearDisposable();
    return operation();
  }
}
const write = <T>(store: Store, key: IDBValidKey, value: T, remove = false) =>
  retryQuota(() => rawWrite(store, key, value, remove));
async function catalogScope(): Promise<string> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    const store = tx.objectStore("settings");
    const request = store.get("catalog-scope");
    let scope: string;
    request.onsuccess = () => {
      scope = isScope(request.result) ? request.result : newScope();
      if (scope !== request.result) store.put(scope, "catalog-scope");
    };
    tx.oncomplete = () => resolve(scope);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
async function setPreferences(value: Preferences) {
  const next = decodePreferences(value);
  return retryQuota(async () => {
    const db = await open();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["settings", "cache"], "readwrite");
      const store = tx.objectStore("settings");
      const request = store.get("preferences");
      request.onsuccess = () => {
        try {
          const previous = decodePreferences(request.result);
          store.put(next, "preferences");
          if (
            previous.token !== next.token ||
            previous.language !== next.language
          ) {
            store.put(newScope(), "catalog-scope");
            tx.objectStore("cache").clear();
          }
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  });
}
async function pruneLegacyCache() {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("cache", "readwrite");
    const store = tx.objectStore("cache");
    const request = store.getAllKeys();
    request.onsuccess = () =>
      request.result.forEach((key) => {
        if (key !== snapshotKey) store.delete(key);
      });
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
async function setCatalogSnapshot(scope: string, value: unknown, ttl: number) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["settings", "cache"], "readwrite");
    const request = tx.objectStore("settings").get("catalog-scope");
    request.onsuccess = () => {
      if (request.result === scope)
        tx.objectStore("cache").put(
          { value, expires: Date.now() + ttl },
          snapshotKey,
        );
    };
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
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
async function showFollows() {
  return (await all<unknown>("settings")).flatMap((value) => {
    const parsed = followSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
}
async function setShowFollow(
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
async function recordReminderConflict(
  seriesId: number,
  serverState: {
    revision: number;
    following: boolean;
    remindersEnabled: boolean;
  },
) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("settings", "readwrite");
    const store = tx.objectStore("settings");
    const key = `show-follow:${seriesId}`;
    const request = store.get(key);
    request.onsuccess = () => {
      const previous = followSchema.safeParse(request.result);
      if (
        previous.success &&
        serverState.revision >= (previous.data.serverState?.revision ?? 0)
      )
        store.put({ ...previous.data, serverState }, key);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
async function reconcileReminderConflicts() {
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
        cursor.update({ ...local, ...serverState });
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
let historyMigration: Promise<unknown> | undefined;
async function episodeHistory() {
  historyMigration ??= migrateEpisodeHistory().catch((error) => {
    historyMigration = undefined;
    throw error;
  });
  await historyMigration;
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
async function setProgress(value: Progress) {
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
async function reminderAcknowledgements(): Promise<number[]> {
  const parsed = z
    .array(z.number().int().positive())
    .safeParse(await read("settings", "reminder-acks"));
  return parsed.success ? parsed.data : [];
}
async function updateReminderAcknowledgements(ids: number[], remove = false) {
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
async function reminderInbox(): Promise<ReminderInbox> {
  const parsed = reminderInboxSchema.safeParse(
    await read("settings", "reminder-inbox"),
  );
  return parsed.success ? parsed.data : { items: [], updatedAt: 0 };
}
const seasonUndoSchema = z.array(
  z.object({
    key: z.string(),
    progress: progressSchema.nullable(),
    history: historySchema.nullable(),
  }),
);
async function setSeasonWatched(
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
  await episodeHistory();
  const db = await open();
  return new Promise<z.infer<typeof seasonUndoSchema>>((resolve, reject) => {
    const tx = db.transaction(["settings", "progress"], "readwrite");
    const settings = tx.objectStore("settings");
    const progress = tx.objectStore("progress");
    const histories = settings.getAll();
    const entries = progress.getAll();
    let ready = 0;
    let undo: z.infer<typeof seasonUndoSchema> = [];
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
async function restoreSeasonWatched(value: z.infer<typeof seasonUndoSchema>) {
  const entries = seasonUndoSchema.parse(value);
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["settings", "progress"], "readwrite");
    for (const entry of entries) {
      const progress = tx.objectStore("progress"),
        settings = tx.objectStore("settings");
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
  });
}
export const repositories = {
  subtitlePreference: async (key: string) => {
    const parsed = subtitlePreferenceSchema.safeParse(
      await read<unknown>(
        "settings",
        `subtitle-preference:${subtitleTitleKeySchema.parse(key)}`,
      ),
    );
    return parsed.success ? parsed.data : undefined;
  },
  setSubtitlePreference: async (key: string, value: SubtitlePreference) =>
    write(
      "settings",
      `subtitle-preference:${subtitleTitleKeySchema.parse(key)}`,
      subtitlePreferenceSchema.parse(value),
    ),
  savedSubtitle: async (key: string) => {
    const parsed = savedSubtitleSchema.safeParse(
      await read<unknown>("settings", savedSubtitleStorageKey(key)),
    );
    return parsed.success ? parsed.data : undefined;
  },
  setSavedSubtitle: async (key: string, value: SavedSubtitle) =>
    write(
      "settings",
      savedSubtitleStorageKey(key),
      savedSubtitleSchema.parse(value),
    ),
  clearSavedSubtitle: async (key: string) =>
    write("settings", savedSubtitleStorageKey(key), null, true),
  setSeasonWatched,
  restoreSeasonWatched,
  reminderAcknowledgements,
  updateReminderAcknowledgements,
  reminderInbox,
  setReminderInbox: (value: ReminderInbox) =>
    write("settings", "reminder-inbox", reminderInboxSchema.parse(value)),
  showFollows,
  recordReminderConflict,
  reconcileReminderConflicts,
  setShowFollow,
  episodeHistory,
  preferences: async () =>
    decodePreferences(await read<unknown>("settings", "preferences")),
  setPreferences,
  catalogScope,
  clearDisposable,
  pruneLegacyCache,
  setCatalogSnapshot,
  saved: async () =>
    (await all<unknown>("saved")).flatMap((value) => {
      const media = decodeMedia(value);
      return media ? [media] : [];
    }),
  save: (media: Media) =>
    write("saved", mediaKey(media), mediaSchema.parse(media)),
  unsave: (media: Media) => write("saved", mediaKey(media), null, true),
  progress: async () =>
    (await all<unknown>("progress")).flatMap((value) => {
      const progress = decodeProgress(value);
      return progress ? [progress] : [];
    }),
  removeProgress: async (key: string) => {
    await episodeHistory();
    await write("progress", key, null, true);
  },
  setProgress,
  source: async (key: string) =>
    decodeSource(await read<unknown>("sources", key), key),
  setSource: (value: Source) =>
    write("sources", value.key, sourceSchema.parse(value)),
  cache: async (key: string) => {
    const result = cacheEnvelopeSchema.safeParse(
      await read<unknown>("cache", key),
    );
    return result.success ? result.data : undefined;
  },
  setCache: <T>(key: string, value: T, ttl: number) =>
    write("cache", key, { value, expires: Date.now() + ttl }),
};
