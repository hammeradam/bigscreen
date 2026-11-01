import { expect, it } from "vitest";
import { clock, formatRuntime, validateMediaUrl } from "../src/lib/media";
it("only accepts complete HTTPS media sources without embedded credentials", () => {
  expect(validateMediaUrl(" https://example.org/a.mp4 ")).toBe(
    "https://example.org/a.mp4",
  );
  for (const url of [
    "javascript:alert(1)",
    "http://example.org/a.mp4",
    "https://name:pass@example.org/a.mp4",
    "not a url",
  ])
    expect(() => validateMediaUrl(url)).toThrow();
});
it("formats playback times", () => {
  expect(clock(5057)).toBe("1:24:17");
  expect(clock(65)).toBe("1:05");
});
it("formats catalog runtimes in hours and minutes", () => {
  expect(formatRuntime(137)).toBe("2h 17m");
  expect(formatRuntime(42)).toBe("0h 42m");
});
it("resumes short videos and explicitly unwatched positions without a fixed cutoff", async () => {
  const { resumePosition } = await import("../src/lib/media");
  const { catalog } = await import("./fixtures/catalog");
  const entry = {
    key: "movie:1",
    media: catalog[0],
    seconds: 2,
    duration: 5,
    updatedAt: 1,
  };
  expect(resumePosition(entry, 5, false)).toBe(2);
  expect(
    resumePosition(
      { ...entry, seconds: 95, duration: 100, watched: false },
      100,
      false,
    ),
  ).toBe(95);
  expect(resumePosition({ ...entry, watched: true }, 5, false)).toBe(0);
  expect(resumePosition(entry, 5, true)).toBe(0);
});
