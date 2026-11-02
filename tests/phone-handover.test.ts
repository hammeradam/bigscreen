import { describe, expect, it } from "vitest";
import {
  catalogTokenMessage,
  progressMessage,
} from "../src/features/phone/handover";
import type { Media, Progress } from "../src/types";

const media = { id: 1, type: "movie", title: "Alien" } as Media;

const entry = (overrides: Partial<Progress> = {}): Progress => ({
  key: "movie:1",
  media,
  seconds: 98,
  duration: 100,
  updatedAt: 10,
  ...overrides,
});

describe("phone handover messages", () => {
  it("publishes the effective watched state", () => {
    const parsed = JSON.parse(
      progressMessage([entry({ watched: undefined, seconds: 98 })]),
    );
    expect(parsed).toEqual({
      kind: "progress",
      entries: [{ key: "movie:1", watched: true, updatedAt: 10 }],
    });
  });

  it("keeps an unfinished episode unwatched", () => {
    const parsed = JSON.parse(
      progressMessage([entry({ watched: undefined, seconds: 20 })]),
    );
    expect(parsed.entries[0].watched).toBe(false);
  });

  it("sends keys and flags only, never media metadata", () => {
    const message = progressMessage([entry()]);
    expect(message).not.toContain("Alien");
    expect(JSON.parse(message).entries[0]).toEqual({
      key: "movie:1",
      watched: true,
      updatedAt: 10,
    });
  });

  it("caps progress at 500 newest entries", () => {
    const entries = Array.from({ length: 600 }, (_, index) =>
      entry({ key: `movie:${index + 1}`, updatedAt: index }),
    );
    const parsed = JSON.parse(progressMessage(entries));
    expect(parsed.entries).toHaveLength(500);
    expect(parsed.entries[0].updatedAt).toBe(599);
  });

  it("builds the token message with the language", () => {
    expect(JSON.parse(catalogTokenMessage("tmdb-token", "en-GB"))).toEqual({
      kind: "catalog-token",
      token: "tmdb-token",
      language: "en-GB",
    });
  });
});
