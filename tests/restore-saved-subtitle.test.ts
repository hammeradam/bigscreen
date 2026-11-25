import { beforeEach, expect, it, vi } from "vitest";
import { openSubtitlesRequest } from "../src/lib/openSubtitles";
import { restoreSavedSubtitle } from "../src/features/playback/restoreSavedSubtitle";
vi.mock("../src/lib/openSubtitles", () => ({
  openSubtitlesRequest: vi.fn(),
}));
const request = vi.mocked(openSubtitlesRequest);
const saved = {
  version: 1 as const,
  provider: "opensubtitles" as const,
  fileId: 42,
  language: "pt-br",
  label: "OpenSubtitles · pt-br · Dune WEB",
  savedAt: 1,
};
beforeEach(() => request.mockReset());
it("searches in the saved language and downloads the saved file", async () => {
  request.mockResolvedValueOnce({
    results: [
      { fileId: 7, language: "pt-br", label: "Other" },
      { fileId: 42, language: "pt-br", label: "Dune WEB" },
    ],
  });
  request.mockResolvedValueOnce({
    text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\ncue\n\n",
  });
  const result = await restoreSavedSubtitle(
    saved,
    { type: "movie", id: 693134 },
    undefined,
    new AbortController().signal,
  );
  expect(request.mock.calls[0]).toEqual([
    "search",
    {
      type: "movie",
      id: 693134,
      season: undefined,
      episode: undefined,
      language: "pt-br",
    },
    expect.any(AbortSignal),
  ]);
  expect(request.mock.calls[1]).toEqual([
    "download",
    { fileId: 42 },
    expect.any(AbortSignal),
  ]);
  expect(result).toEqual({
    status: "restored",
    label: saved.label,
    text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\ncue\n\n",
  });
});
it("reports a missing file without downloading", async () => {
  request.mockResolvedValueOnce({
    results: [{ fileId: 7, language: "pt-br", label: "Other" }],
  });
  const result = await restoreSavedSubtitle(
    saved,
    { type: "movie", id: 693134 },
    undefined,
    new AbortController().signal,
  );
  expect(result).toEqual({ status: "missing" });
  expect(request).toHaveBeenCalledTimes(1);
});
it("sends season and episode for a series", async () => {
  request.mockResolvedValueOnce({
    results: [{ fileId: 42, language: "pt-br", label: "Dune WEB" }],
  });
  request.mockResolvedValueOnce({ text: "WEBVTT\n\n" });
  await restoreSavedSubtitle(
    saved,
    { type: "tv", id: 9 },
    { id: 1, season: 2, number: 3, title: "", overview: "", still: null },
    new AbortController().signal,
  );
  expect(request.mock.calls[0][1]).toMatchObject({
    type: "tv",
    id: 9,
    season: 2,
    episode: 3,
  });
});
