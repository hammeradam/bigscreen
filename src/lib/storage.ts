import {
  defaults,
  type Preferences,
  type Progress,
  type Media,
  type Source,
  mediaKey,
} from "../types";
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
async function write<T>(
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
export const storage = {
  preferences: async (): Promise<Preferences> => ({
    ...defaults,
    ...(await read<Partial<Preferences>>("settings", "preferences")),
  }),
  setPreferences: (value: Preferences) =>
    write("settings", "preferences", value),
  saved: () => all<Media>("saved"),
  save: (media: Media) => write("saved", mediaKey(media), media),
  unsave: (media: Media) => write("saved", mediaKey(media), null, true),
  progress: () => all<Progress>("progress"),
  removeProgress: (key: string) => write("progress", key, null, true),
  setProgress: (value: Progress) => write("progress", value.key, value),
  source: (key: string) => read<Source>("sources", key),
  setSource: (value: Source) => write("sources", value.key, value),
  cache: <T>(key: string) => read<{ value: T; expires: number }>("cache", key),
  setCache: <T>(key: string, value: T, ttl: number) =>
    write("cache", key, { value, expires: Date.now() + ttl }),
};
