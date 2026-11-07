import { z } from "zod";
const id = z.number().int().positive();
export const reminderItemSchema = z.object({
  seriesId: id,
  episodeId: id,
  season: id,
  episode: id,
  airDate: z.string(),
  seriesTitle: z.string().optional(),
});
export const reminderInboxSchema = z.object({
  items: z.array(reminderItemSchema),
  updatedAt: z.number().nonnegative(),
});
export type ReminderInbox = z.infer<typeof reminderInboxSchema>;
