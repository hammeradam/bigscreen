import type { Progress } from "../types";
import { isWatched } from "./progress";
export function validateMediaUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a complete HTTPS URL.");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Use an HTTPS URL without embedded credentials.");
  return url.href;
}
export const clock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h ? `${h}:` : ""}${h ? String(m).padStart(2, "0") : m}:${String(s).padStart(2, "0")}`;
};
export const formatRuntime = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

export function resumePosition(
  entry: Progress | undefined,
  duration: number,
  restart: boolean,
) {
  if (
    restart ||
    !entry ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    isWatched({ ...entry, duration }) ||
    entry.seconds >= duration
  )
    return 0;
  return Math.max(0, entry.seconds);
}
