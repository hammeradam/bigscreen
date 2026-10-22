import { expect, it } from "vitest";
import { clock, validateMediaUrl } from "../src/lib/media";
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
