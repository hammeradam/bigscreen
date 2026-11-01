import { describe, expect, it } from "vitest";
import { messageOf } from "../src/lib/errors";

describe("messageOf", () => {
  it("uses an Error message", () => {
    expect(messageOf(new Error("playback failed"), "fallback")).toBe(
      "playback failed",
    );
  });
  it("falls back for unknown or empty errors", () => {
    expect(messageOf("nope", "fallback")).toBe("fallback");
    expect(messageOf(undefined, "fallback")).toBe("fallback");
    expect(messageOf(new Error(""), "fallback")).toBe("fallback");
  });
});
