import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { storage } from "../lib/storage";
import { isWatched } from "../lib/progress";
import {
  mediaKey,
  playbackKey,
  type Media,
  type Episode,
  type Progress,
} from "../types";
export const libraryKeys = {
  saved: ["library", "saved"],
  progress: ["library", "progress"],
} as const;
type Repository = Pick<
  typeof storage,
  "saved" | "progress" | "save" | "unsave" | "setProgress" | "removeProgress"
>;
const localOptions = {
  staleTime: Infinity,
  gcTime: Infinity,
  retry: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;
export const savedQuery = (repo: Repository = storage) =>
  queryOptions({
    ...localOptions,
    queryKey: libraryKeys.saved,
    queryFn: () => repo.saved(),
  });
export const progressQuery = (repo: Repository = storage) =>
  queryOptions({
    ...localOptions,
    queryKey: libraryKeys.progress,
    queryFn: () => repo.progress(),
  });

export function createLibraryCommands(
  client: QueryClient,
  repo: Repository = storage,
) {
  const pending = new Map<
    string,
    { operation: string; promise: Promise<unknown> }
  >();
  let undo: Progress | undefined;
  function run<T>(
    key: string,
    operation: string,
    action: () => Promise<T>,
  ): Promise<T> {
    const previous = pending.get(key);
    if (previous) {
      if (previous.operation === operation)
        return previous.promise as Promise<T>;
      return previous.promise
        .catch(() => {})
        .then(() => run(key, operation, action));
    }
    const promise = Promise.resolve()
      .then(action)
      .finally(() => {
        if (pending.get(key)?.promise === promise) pending.delete(key);
      });
    pending.set(key, { operation, promise });
    return promise;
  }
  const publishProgress = (entry: Progress) =>
    client.setQueryData<Progress[]>(libraryKeys.progress, (items = []) => [
      ...items.filter((p) => p.key !== entry.key),
      entry,
    ]);
  return {
    load: () =>
      Promise.all([
        client.ensureQueryData(savedQuery(repo)),
        client.ensureQueryData(progressQuery(repo)),
      ]),
    publishProgress,
    toggleSaved(media: Media) {
      const key = mediaKey(media);
      return run(`saved:${key}`, "toggle", async () => {
        const items = await client.ensureQueryData(savedQuery(repo));
        const remove = items.some((item) => mediaKey(item) === key);
        if (remove) await repo.unsave(media);
        else await repo.save(media);
        client.setQueryData<Media[]>(libraryKeys.saved, (current = []) =>
          remove
            ? current.filter((item) => mediaKey(item) !== key)
            : [...current.filter((item) => mediaKey(item) !== key), media],
        );
        return !remove;
      });
    },
    markWatched(media: Media, episode?: Episode) {
      const key = playbackKey(media, episode);
      return run(`progress:${key}`, "toggle-watch", async () => {
        const entries = await client.ensureQueryData(progressQuery(repo));
        const previous = entries.find((entry) => entry.key === key);
        const watched = !previous || !isWatched(previous);
        const entry: Progress = {
          key,
          media,
          episode,
          seconds: previous?.seconds || 0,
          duration:
            previous?.duration || (episode?.runtime || media.runtime || 0) * 60,
          updatedAt: Date.now(),
          watched,
        };
        await repo.setProgress(entry);
        publishProgress(entry);
        return watched;
      });
    },
    removeProgress(key: string) {
      return run(`progress:${key}`, "remove", async () => {
        const entries = await client.ensureQueryData(progressQuery(repo));
        const previous = entries.find((entry) => entry.key === key);
        await repo.removeProgress(key);
        client.setQueryData<Progress[]>(libraryKeys.progress, (items = []) =>
          items.filter((item) => item.key !== key),
        );
        undo = previous;
      });
    },
    watchProgress(entry: Progress) {
      return run(`progress:${entry.key}`, "watch", async () => {
        const updated = { ...entry, watched: true, updatedAt: Date.now() };
        await repo.setProgress(updated);
        publishProgress(updated);
        undo = entry;
      });
    },
    undoRemove() {
      const entry = undo;
      if (!entry) return Promise.resolve();
      return run(`progress:${entry.key}`, "undo", async () => {
        await repo.setProgress(entry);
        publishProgress(entry);
        if (undo === entry) undo = undefined;
      });
    },
  };
}
