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
import { type Media, type Source, mediaKey } from "../types";
import {
  decodePreferences,
  decodeMedia,
  decodeProgress,
  decodeSource,
} from "./decoders";
import { cacheEnvelopeSchema, mediaSchema, sourceSchema } from "./schemas";
import { all, read, write, clearDisposable } from "./idb";
import {
  catalogScope,
  setPreferences,
  pruneLegacyCache,
  setCatalogSnapshot,
} from "./catalogRepository";
import {
  showFollows,
  setShowFollow,
  recordReminderConflict,
  reconcileReminderConflicts,
  episodeHistory,
  setProgress,
  reminderAcknowledgements,
  updateReminderAcknowledgements,
  reminderInbox,
  setSeasonWatched,
  watchEpisodeProgress,
  restoreProgressSnapshots,
} from "./showRepository";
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
  restoreSeasonWatched: restoreProgressSnapshots,
  watchEpisodeProgress,
  restoreProgressSnapshots,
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
