import {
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
export const repositories = {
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
  removeProgress: (key: string) => write("progress", key, null, true),
  setProgress: (value: Progress) =>
    write("progress", value.key, progressSchema.parse(value)),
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
