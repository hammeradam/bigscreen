import {
  openSubtitlesRequest,
  type OpenSubtitleResult,
} from "../../lib/openSubtitles";
import type { SavedSubtitle } from "../../lib/savedSubtitle";
import type { Episode, Media } from "../../types";

export type RestoreSavedSubtitleResult =
  { status: "restored"; label: string; text: string } | { status: "missing" };

// Fetch the exact file that was chosen before. The native host only allows a
// download for a file returned by the latest search, so search first and give
// up when the file has dropped out of the result window.
export async function restoreSavedSubtitle(
  saved: SavedSubtitle,
  media: Pick<Media, "type" | "id">,
  episode: Episode | undefined,
  signal: AbortSignal,
): Promise<RestoreSavedSubtitleResult> {
  const response = await openSubtitlesRequest<{
    results: OpenSubtitleResult[];
  }>(
    "search",
    {
      type: media.type,
      id: media.id,
      season: episode?.season,
      episode: episode?.number,
      language: saved.language,
    },
    signal,
  );
  const result = response.results.find((item) => item.fileId === saved.fileId);
  if (!result) return { status: "missing" };
  const download = await openSubtitlesRequest<{ text: string }>(
    "download",
    { fileId: result.fileId },
    signal,
  );
  return { status: "restored", label: saved.label, text: download.text };
}
