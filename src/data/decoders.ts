import {
  defaults,
  type Media,
  type Preferences,
  type Progress,
  type Source,
} from "../types";
import {
  preferencesSchema,
  mediaSchema,
  progressSchema,
  sourceSchema,
} from "./schemas";
export function decodePreferences(value: unknown): Preferences {
  return preferencesSchema.parse(
    typeof value === "object" && value !== null ? value : defaults,
  );
}
export function decodeMedia(value: unknown): Media | undefined {
  const result = mediaSchema.safeParse(value);
  return result.success ? result.data : undefined;
}
export function decodeProgress(value: unknown): Progress | undefined {
  const result = progressSchema.safeParse(value);
  return result.success ? result.data : undefined;
}
export function decodeSource(value: unknown, key: string): Source | undefined {
  const result = sourceSchema.safeParse(value);
  return result.success && result.data.key === key ? result.data : undefined;
}
