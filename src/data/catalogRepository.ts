import { open, retryQuota } from "./idb";
import { decodePreferences } from "./decoders";
import type { Preferences } from "../types";
const snapshotKey = "catalog-query-client";
function newScope() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}
const isScope = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
export async function catalogScope(): Promise<string> {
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
export async function setPreferences(value: Preferences) {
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
export async function pruneLegacyCache() {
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
export async function setCatalogSnapshot(
  scope: string,
  value: unknown,
  ttl: number,
) {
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
