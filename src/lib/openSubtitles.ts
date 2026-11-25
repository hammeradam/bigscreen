import { directRequest } from "../platform/directTransport";
import { isDirectHost } from "../platform/runtime";
export interface OpenSubtitleResult {
  fileId: number;
  language: string;
  label: string;
}
export interface SubtitleDownload {
  fileId: number;
  language: string;
  label: string;
  text: string;
}
export async function openSubtitlesRequest<T>(
  operation: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  if (!isDirectHost())
    throw new Error(
      "OpenSubtitles is available in CineSphere Direct on the TV.",
    );
  const result = await directRequest<T & { error?: string }>(
    `/tv/opensubtitles/${operation}`,
    body,
    { signal, timeoutMs: 45000 },
  );
  if (result.error) throw new Error(result.error);
  return result;
}
