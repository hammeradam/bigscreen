import { expect, it } from "vitest";
import { audioOptions } from "../src/lib/audioTracks";
it("names languages and preserves commentary and channel distinctions", () => {
  expect(
    audioOptions([
      { id: "a", language: "eng", channels: "2" },
      { id: "b", language: "hun", roles: ["commentary"] },
      { id: "c", label: "Original", language: "fr", roles: ["description"] },
    ]).map((x) => x.label),
  ).toEqual([
    "English · 2 channels",
    "Hungarian · Commentary",
    "Original · French · Audio description",
  ]);
});
it("keeps same-language tracks distinguishable and uses a neutral fallback", () => {
  expect(
    audioOptions([
      { id: "a", language: "en" },
      { id: "b", language: "en" },
      { id: "c" },
    ]).map((x) => x.label),
  ).toEqual(["English · Track 1", "English · Track 2", "Audio 3"]);
  expect(
    audioOptions([{ id: "a", label: "English", language: "en" }])[0].label,
  ).toBe("English");
});
