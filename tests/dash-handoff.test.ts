import { describe, expect, it } from "vitest";
import * as handoff from "../src/lib/streamHandoff";
const dash = {
  url: `http://127.0.0.1:9376/tv/stream/${"a".repeat(32)}/manifest.mpd`,
  codecs: ["hev1.1.6.L90.90"],
};
describe("DASH handoff trust boundary", () => {
  it("accepts only an opaque native relay address with bounded video codecs", () => {
    expect(handoff.prepareDashStream(dash)).toEqual(dash);
  });
  it.each([
    { ...dash, url: dash.url.replace("127.0.0.1", "localhost") },
    { ...dash, url: dash.url + "?url=https://secret.invalid" },
    { ...dash, url: dash.url + "#secret" },
    { ...dash, url: dash.url.replace("127.0.0.1", "user@127.0.0.1") },
    { ...dash, codecs: [] },
    { ...dash, codecs: ["mp4a.40.2"] },
    { ...dash, codecs: ['hev1.";private'] },
    { ...dash, codecs: Array(33).fill("avc1.640028") },
  ])("rejects untrusted DASH registration %j", (value) => {
    expect(() => handoff.prepareDashStream(value)).toThrow(
      "Invalid DASH handoff.",
    );
  });
});
