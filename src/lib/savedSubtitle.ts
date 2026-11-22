import { z } from "zod";

// A saved track never carries subtitle text, only what is needed to fetch it
// again from OpenSubtitles for the exact movie or episode.
export const savedSubtitleKeySchema = z
  .string()
  .regex(/^(movie:[1-9]\d*|tv:[1-9]\d*:\d+:[1-9]\d*)$/);
export const savedSubtitleSchema = z.object({
  version: z.literal(1),
  provider: z.literal("opensubtitles"),
  fileId: z.number().int().positive(),
  language: z.string().regex(/^[a-z]{2,3}(-[a-z]{2})?$/),
  label: z.string().trim().min(1).max(256),
  savedAt: z.number().int().nonnegative(),
});
export type SavedSubtitle = z.infer<typeof savedSubtitleSchema>;
export const savedSubtitleStorageKey = (key: string) =>
  `saved-subtitle:${savedSubtitleKeySchema.parse(key)}`;
