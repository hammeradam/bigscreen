import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { repositories } from "../src/data/repositories";
import { catalog } from "./fixtures/catalog";

it("persists follow revisions and unfollow tombstones without changing saved titles", async () => {
  await repositories.setShowFollow(123, true, true);
  await repositories.setShowFollow(123, false, false);
  expect(await repositories.showFollows()).toEqual([
    expect.objectContaining({ seriesId: 123, following: false, revision: 2 }),
  ]);
  expect(await repositories.saved()).toEqual([]);
});
it("retains episode completion after resume cleanup and supports explicit unwatch", async () => {
  const media = { ...catalog[0], type: "tv" as const, id: 123 };
  const episode = {
    id: 456,
    season: 1,
    number: 1,
    title: "One",
    overview: "",
    still: null,
  };
  const entry = {
    key: "tv:123:1:1",
    media,
    episode,
    seconds: 99,
    duration: 100,
    updatedAt: 1,
  };
  await repositories.setProgress(entry);
  await repositories.removeProgress(entry.key);
  expect(await repositories.episodeHistory()).toEqual([
    expect.objectContaining({ key: entry.key, watched: true }),
  ]);
  await repositories.setProgress({ ...entry, watched: false, updatedAt: 2 });
  expect(await repositories.episodeHistory()).toEqual([
    expect.objectContaining({ watched: false }),
  ]);
});
it("does not treat provider launch bookmarks as watched", async () => {
  await repositories.setProgress({
    key: "tv:124:1:1",
    media: { ...catalog[0], type: "tv", id: 124 },
    episode: {
      id: 457,
      season: 1,
      number: 1,
      title: "One",
      overview: "",
      still: null,
    },
    provider: "vidsrc",
    seconds: 0,
    duration: 0,
    updatedAt: 1,
  });
  expect(
    (await repositories.episodeHistory()).some((e) => e.key === "tv:124:1:1"),
  ).toBe(false);
});
it("keeps completed history when a provider is launched again", async () => {
  const media = { ...catalog[0], type: "tv" as const, id: 125 };
  const episode = {
    id: 458,
    season: 1,
    number: 1,
    title: "One",
    overview: "",
    still: null,
  };
  const entry = {
    key: "tv:125:1:1",
    media,
    episode,
    seconds: 100,
    duration: 100,
    updatedAt: 1,
    watched: true,
  };
  await repositories.setProgress(entry);
  await repositories.setProgress({
    ...entry,
    provider: "vidsrc",
    seconds: 0,
    duration: 0,
    watched: false,
    updatedAt: 2,
  });
  expect(
    (await repositories.episodeHistory()).find((e) => e.key === entry.key)
      ?.watched,
  ).toBe(true);
});
it("imports completed legacy episodes already present before tracking existed", async () => {
  const media = { ...catalog[0], type: "tv" as const, id: 126 };
  const episode = {
    id: 459,
    season: 1,
    number: 1,
    title: "One",
    overview: "",
    still: null,
  };
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("cinesphere");
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("progress", "readwrite");
      tx.objectStore("progress").put(
        {
          key: "tv:126:1:1",
          media,
          episode,
          seconds: 100,
          duration: 100,
          updatedAt: 1,
        },
        "tv:126:1:1",
      );
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
  vi.resetModules();
  const { repositories: restarted } = await import("../src/data/repositories");
  expect(
    (await restarted.episodeHistory()).find((e) => e.key === "tv:126:1:1")
      ?.watched,
  ).toBe(true);
});
it("keeps completed history during a partial rewatch until explicitly marked unwatched", async () => {
  const media = { ...catalog[0], type: "tv" as const, id: 127 };
  const episode = {
    id: 460,
    season: 1,
    number: 1,
    title: "One",
    overview: "",
    still: null,
  };
  const entry = {
    key: "tv:127:1:1",
    media,
    episode,
    seconds: 100,
    duration: 100,
    updatedAt: 1,
  };
  await repositories.setProgress(entry);
  await repositories.setProgress({ ...entry, seconds: 20, updatedAt: 2 });
  expect(
    (await repositories.episodeHistory()).find((e) => e.key === entry.key)
      ?.watched,
  ).toBe(true);
});
it("marks a season atomically and restores earlier completion and resume state", async () => {
  const media = { ...catalog[0], type: "tv" as const, id: 128 };
  const episodes = [1, 2].map((number) => ({
    id: 470 + number,
    season: 1,
    number,
    title: `Episode ${number}`,
    overview: "",
    still: null,
  }));
  const undo = await repositories.setSeasonWatched(media, episodes, true);
  expect(
    (await repositories.episodeHistory())
      .filter((e) => e.key.startsWith("tv:128:"))
      .every((e) => e.watched),
  ).toBe(true);
  expect(
    (await repositories.episodeHistory()).filter((e) =>
      e.key.startsWith("tv:128:"),
    ),
  ).toHaveLength(2);
  await repositories.restoreSeasonWatched(undo);
  expect(
    (await repositories.episodeHistory()).filter((e) =>
      e.key.startsWith("tv:128:"),
    ),
  ).toEqual([]);
  expect(
    (await repositories.progress()).filter((e) => e.key.startsWith("tv:128:")),
  ).toEqual([]);
});
it("manual toggle respects durable history after resume entry removal", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  const { createLibraryCommands } = await import("../src/data/library");
  const client = new QueryClient();
  const commands = createLibraryCommands(client);
  try {
    const media = { ...catalog[0], type: "tv" as const, id: 129 };
    const episode = {
      id: 480,
      season: 1,
      number: 1,
      title: "One",
      overview: "",
      still: null,
    };
    expect(await commands.markWatched(media, episode)).toBe(true);
    await commands.removeProgress("tv:129:1:1");
    expect(await commands.markWatched(media, episode)).toBe(false);
  } finally {
    client.clear();
  }
});
