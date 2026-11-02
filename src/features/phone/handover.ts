import { isWatched } from "../../lib/progress";
import type { Progress } from "../../types";

export function catalogTokenMessage(token: string, language: string): string {
  return JSON.stringify({
    kind: "catalog-token",
    token: token.slice(0, 4096),
    language: language.slice(0, 16),
  });
}

// Keys and effective flags only. Media metadata never leaves the app, and the
// host replaces its snapshot with each message.
export function progressMessage(progress: Progress[]): string {
  const entries = [...progress]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 500)
    .map((entry) => ({
      key: entry.key,
      watched: isWatched(entry),
      updatedAt: entry.updatedAt,
    }));
  return JSON.stringify({ kind: "progress", entries });
}
