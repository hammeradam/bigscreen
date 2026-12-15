import { describe, expect, it } from "vitest";
import { artworkColor } from "../src/lib/artworkColor";

describe("artwork background tint", () => {
  it("preserves warm and cool hues within a dark surface", () => {
    expect(artworkColor(new Uint8ClampedArray([250, 120, 30, 255]))).toBe(
      "28, 24, 22",
    );
    expect(artworkColor(new Uint8ClampedArray([30, 110, 240, 255]))).toBe(
      "10, 23, 39",
    );
  });
  it("ignores transparent pixels and empty white or black artwork", () => {
    expect(
      artworkColor(
        new Uint8ClampedArray([255, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 255]),
      ),
    ).toBeUndefined();
  });
});
