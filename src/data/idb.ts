const stores = ["settings", "saved", "progress", "sources", "cache"] as const;
type Store = (typeof stores)[number];
let connection: Promise<IDBDatabase> | undefined;
export function open(): Promise<IDBDatabase> {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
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
        reject(request.error || new Error("Could not open IndexedDB."));
      };
      request.onblocked = () => {
        reject(
          new Error("Close other CineSphere tabs to update local storage."),
        );
      };
    }).catch((error: unknown) => {
      connection = undefined;
      throw error;
    });
  return connection;
}
export async function read<T>(
  store: Store,
  key: IDBValidKey,
): Promise<T | undefined> {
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
export async function all<T>(store: Store): Promise<T[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function clearDisposable() {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("cache", "readwrite");
    tx.objectStore("cache").clear();
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
export async function retryQuota<T>(operation: () => Promise<T>): Promise<T> {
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
export const write = <T>(
  store: Store,
  key: IDBValidKey,
  value: T,
  remove = false,
) => retryQuota(() => rawWrite(store, key, value, remove));
