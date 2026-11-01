import { afterEach, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { createLibraryCommands, libraryKeys } from "../src/data/library";
import { catalog } from "./fixtures/catalog";
import { mediaKey, type Media, type Progress } from "../src/types";
const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));
function setup() {
  const client = new QueryClient();
  clients.push(client);
  const saved = new Map<string, Media>();
  const progress = new Map<string, Progress>();
  const repo = {
    saved: async () => [...saved.values()],
    progress: async () => [...progress.values()],
    save: async (media: Media) => {
      saved.set(mediaKey(media), media);
    },
    unsave: async (media: Media) => {
      saved.delete(mediaKey(media));
    },
    setProgress: async (entry: Progress) => {
      progress.set(entry.key, entry);
    },
    removeProgress: async (key: string) => {
      progress.delete(key);
    },
  };
  return { client, saved, progress, repo };
}
it("releases a failed key for retry without publishing an uncommitted save", async () => {
  const { client, repo, saved } = setup();
  const write = repo.save;
  let fail = true;
  repo.save = async (media) => {
    if (fail) throw new Error("quota");
    await write(media);
  };
  const commands = createLibraryCommands(client, repo);
  await commands.load();
  await expect(commands.toggleSaved(catalog[0])).rejects.toThrow("quota");
  expect(client.getQueryData(libraryKeys.saved)).toEqual([]);
  fail = false;
  await commands.toggleSaved(catalog[0]);
  expect(saved.size).toBe(1);
  expect(client.getQueryData(libraryKeys.saved)).toHaveLength(1);
});
it("removes and undoes progress while a different title is saving", async () => {
  const { client, repo, progress } = setup();
  const entry: Progress = {
    key: mediaKey(catalog[1]),
    media: catalog[1],
    seconds: 20,
    duration: 100,
    updatedAt: 1,
  };
  progress.set(entry.key, entry);
  let finish!: () => void;
  const write = repo.save;
  repo.save = (media) =>
    new Promise<void>((resolve) => {
      finish = () => {
        void write(media).then(resolve);
      };
    });
  const commands = createLibraryCommands(client, repo);
  await commands.load();
  const saving = commands.toggleSaved(catalog[0]);
  await commands.removeProgress(entry.key);
  expect(progress.has(entry.key)).toBe(false);
  await commands.undoRemove();
  expect(progress.get(entry.key)).toEqual(entry);
  expect(client.getQueryData(libraryKeys.progress)).toEqual([entry]);
  finish();
  await saving;
});
