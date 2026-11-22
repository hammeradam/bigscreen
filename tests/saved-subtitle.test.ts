import { expect, it } from "vitest";
import {
  savedSubtitleKeySchema,
  savedSubtitleSchema,
} from "../src/lib/savedSubtitle";
const valid = {
  version: 1,
  provider: "opensubtitles",
  fileId: 42,
  language: "pt-br",
  label: "OpenSubtitles · pt-br · Dune WEB",
  savedAt: 1_700_000_000_000,
};
it("accepts a movie or episode key and a saved track record", () => {
  expect(savedSubtitleKeySchema.parse("movie:693134")).toBe("movie:693134");
  expect(savedSubtitleKeySchema.parse("tv:693134:1:2")).toBe("tv:693134:1:2");
  expect(savedSubtitleKeySchema.parse("tv:693134:0:2")).toBe("tv:693134:0:2");
  expect(savedSubtitleSchema.parse(valid)).toEqual(valid);
});
it("rejects invalid keys, providers, file ids, languages and labels", () => {
  for (const key of ["movie:0", "tv:1:0:0", "tv:1:1", "show:1", "movie:1:1:1"])
    expect(savedSubtitleKeySchema.safeParse(key).success).toBe(false);
  for (const patch of [
    { provider: "vidsrc" },
    { version: 2 },
    { fileId: 0 },
    { fileId: 1.5 },
    { language: "english" },
    { label: " " },
    { label: "x".repeat(257) },
    { savedAt: -1 },
  ])
    expect(savedSubtitleSchema.safeParse({ ...valid, ...patch }).success).toBe(
      false,
    );
});
