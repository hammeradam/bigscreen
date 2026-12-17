import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { storage } from "../src/lib/storage";
import { catalog } from "./fixtures/catalog";
import { defaults, mediaKey } from "../src/types";
describe("IndexedDB persistence", () => {
  it("saves, reads and removes a title without mixing media types", async () => {
    const movie = catalog[0];
    const tv = { ...movie, type: "tv" as const };
    await storage.save(movie);
    await storage.save(tv);
    expect((await storage.saved()).map(mediaKey)).toEqual(
      expect.arrayContaining([`movie:${movie.id}`, `tv:${movie.id}`]),
    );
    await storage.unsave(movie);
    expect((await storage.saved()).map(mediaKey)).not.toContain(
      `movie:${movie.id}`,
    );
    await storage.unsave(tv);
  });
  it("stores settings, title-specific sources and resume positions", async () => {
    await storage.setPreferences({
      ...defaults,
      language: "hu-HU",
      reducedMotion: true,
    });
    expect((await storage.preferences()).language).toBe("hu-HU");
    const key = mediaKey(catalog[0]);
    await storage.setSource({ key, url: "https://example.org/video.mp4" });
    expect((await storage.source(key))?.url).toBe(
      "https://example.org/video.mp4",
    );
    await storage.setProgress({
      key,
      media: catalog[0],
      seconds: 120,
      duration: 600,
      updatedAt: 1,
    });
    expect((await storage.progress()).find((p) => p.key === key)?.seconds).toBe(
      120,
    );
  });
});

async function rawWrite(store: string, key: string, value: unknown) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("cinesphere", 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
it("defaults damaged preference fields individually without losing valid settings", async () => {
  await rawWrite("settings", "preferences", {
    token: null,
    language: "hu-HU",
    autoplay: "yes",
    largeText: true,
    developerButton: "yes",
    backgroundTint: "no",
    pageTransitions: "no",
    focusTargets: "yes",
    layoutBounds: 1,
  });
  const preferences = await storage.preferences();
  expect(preferences.token).toBe("");
  expect(preferences.autoplay).toBe(true);
  expect(preferences.language).toBe("hu-HU");
  expect(preferences.largeText).toBe(true);
  expect(preferences.developerButton).toBe(false);
  expect(preferences.backgroundTint).toBe(true);
  expect(preferences.pageTransitions).toBe(true);
  expect(preferences.focusTargets).toBe(false);
  expect(preferences.layoutBounds).toBe(false);
});
it("skips damaged records while retaining valid saved titles and progress", async () => {
  await storage.save(catalog[0]);
  await rawWrite("saved", "damaged", { id: null, title: 42 });
  await rawWrite("progress", "damaged", { key: "damaged", seconds: "forever" });
  expect((await storage.saved()).map(mediaKey)).toContain(mediaKey(catalog[0]));
  expect(
    (await storage.saved()).every((item) => Number.isSafeInteger(item.id)),
  ).toBe(true);
  expect(
    (await storage.progress()).every(
      (entry) => typeof entry.seconds === "number",
    ),
  ).toBe(true);
});
it("ignores unsafe or mismatched stored sources without resetting other records", async () => {
  await rawWrite("sources", "movie:2", {
    key: "movie:2",
    url: "javascript:alert(1)",
  });
  await rawWrite("sources", "movie:3", {
    key: "movie:4",
    url: "https://media.test/other.mp4",
  });
  expect(await storage.source("movie:2")).toBeUndefined();
  expect(await storage.source("movie:3")).toBeUndefined();
  expect((await storage.saved()).map(mediaKey)).toContain(mediaKey(catalog[0]));
});

it("rotates catalog identity only for connection changes and clears only disposable metadata", async () => {
  await storage.setPreferences({ ...defaults, token: "first" });
  const first = await storage.catalogScope();
  await storage.setCache("old-metadata", { title: "discard" }, 60000);
  await storage.setPreferences({
    ...defaults,
    token: "first",
    largeText: true,
  });
  expect(await storage.catalogScope()).toBe(first);
  await storage.setPreferences({ ...defaults, token: "second" });
  expect(await storage.catalogScope()).not.toBe(first);
  expect(await storage.cache("old-metadata")).toBeUndefined();
  expect((await storage.saved()).map(mediaKey)).toContain(mediaKey(catalog[0]));
});
it("prunes disposable cache and retries a quota-blocked durable write once", async () => {
  await storage.setCache("disposable", { large: "metadata" }, 60000);
  const original = IDBObjectStore.prototype.put;
  let attempts = 0;
  IDBObjectStore.prototype.put = function (
    ...args: Parameters<typeof original>
  ) {
    if (this.name === "saved" && attempts++ === 0)
      throw new DOMException("Quota", "QuotaExceededError");
    return original.apply(this, args);
  };
  try {
    await storage.save(catalog[0]);
  } finally {
    IDBObjectStore.prototype.put = original;
  }
  expect(attempts).toBe(2);
  expect(await storage.cache("disposable")).toBeUndefined();
  expect((await storage.saved()).map(mediaKey)).toContain(mediaKey(catalog[0]));
});
it("rejects an old-scope snapshot that completes after a credential change", async () => {
  const old = await storage.catalogScope();
  await storage.setPreferences({ ...defaults, token: "new-connection" });
  await storage.setCatalogSnapshot(old, { stale: true }, 60000);
  expect(await storage.cache("catalog-query-client")).toBeUndefined();
});

it("persists title subtitle choices independently of global preferences and other titles", async () => {
  const movie = catalog[0];
  const series = { ...movie, type: "tv" as const };
  const global = await storage.preferences();
  expect(await storage.subtitlePreference("movie:987654321")).toBeUndefined();
  await storage.setSubtitlePreference(mediaKey(movie), {
    version: 1,
    enabled: true,
    label: "English",
  });
  await storage.setSubtitlePreference(mediaKey(series), {
    version: 1,
    enabled: false,
    label: null,
  });
  expect(await storage.subtitlePreference(mediaKey(movie))).toEqual({
    version: 1,
    enabled: true,
    label: "English",
  });
  expect(await storage.subtitlePreference(mediaKey(series))).toEqual({
    version: 1,
    enabled: false,
    label: null,
  });
  expect(await storage.preferences()).toEqual(global);
  await storage.setSubtitlePreference(mediaKey(movie), {
    version: 1,
    enabled: true,
    label: null,
  });
  expect((await storage.subtitlePreference(mediaKey(movie)))?.enabled).toBe(
    true,
  );
});
it("ignores malformed subtitle settings and rejects episode-scoped preference keys", async () => {
  await rawWrite("settings", "subtitle-preference:movie:12345", {
    version: 1,
    enabled: "yes",
    label: 3,
  });
  expect(await storage.subtitlePreference("movie:12345")).toBeUndefined();
  await expect(
    storage.setSubtitlePreference("tv:12345:1:2", {
      version: 1,
      enabled: true,
      label: "English",
    }),
  ).rejects.toThrow();
});
it("stores and clears one saved OpenSubtitles track per playback key", async () => {
  const record = {
    version: 1 as const,
    provider: "opensubtitles" as const,
    fileId: 42,
    language: "en",
    label: "OpenSubtitles · en · Dune WEB",
    savedAt: 1,
  };
  await storage.setSavedSubtitle("movie:693134", record);
  await storage.setSavedSubtitle("tv:693134:1:2", {
    ...record,
    fileId: 43,
  });
  expect(await storage.savedSubtitle("movie:693134")).toEqual(record);
  expect((await storage.savedSubtitle("tv:693134:1:2"))?.fileId).toBe(43);
  expect(await storage.savedSubtitle("movie:1")).toBeUndefined();
  await storage.clearSavedSubtitle("movie:693134");
  expect(await storage.savedSubtitle("movie:693134")).toBeUndefined();
  expect((await storage.savedSubtitle("tv:693134:1:2"))?.fileId).toBe(43);
  await rawWrite("settings", "saved-subtitle:movie:2", {
    ...record,
    fileId: "42",
  });
  expect(await storage.savedSubtitle("movie:2")).toBeUndefined();
});
it("accepts a season-zero episode key and rejects a bad key as a rejection", async () => {
  const record = {
    version: 1 as const,
    provider: "opensubtitles" as const,
    fileId: 42,
    language: "en",
    label: "OpenSubtitles · en · Special",
    savedAt: 1,
  };
  await storage.setSavedSubtitle("tv:693134:0:1", record);
  expect((await storage.savedSubtitle("tv:693134:0:1"))?.fileId).toBe(42);
  await storage.clearSavedSubtitle("tv:693134:0:1");
  await expect(storage.clearSavedSubtitle("movie:0")).rejects.toThrow();
  await expect(storage.setSavedSubtitle("movie:0", record)).rejects.toThrow();
});
