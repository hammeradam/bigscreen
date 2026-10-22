import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { storage } from "../src/lib/storage";
import { catalog } from "../src/data/catalog";
import { defaults, mediaKey } from "../src/types";
describe("IndexedDB persistence", () => {
  it("saves, reads and removes a title without mixing media types", async () => {
    const movie = catalog[0];
    const tv = { ...movie, type: "tv" as const };
    await storage.save(movie);
    await storage.save(tv);
    expect((await storage.saved()).map(mediaKey)).toEqual(
      expect.arrayContaining([`movie:${movie.id}`, `tv:${movie.id}`]),
    );
    await storage.unsave(movie);
    expect((await storage.saved()).map(mediaKey)).not.toContain(
      `movie:${movie.id}`,
    );
    await storage.unsave(tv);
  });
  it("stores settings, title-specific sources and resume positions", async () => {
    await storage.setPreferences({
      ...defaults,
      language: "hu-HU",
      reducedMotion: true,
    });
    expect((await storage.preferences()).language).toBe("hu-HU");
    const key = mediaKey(catalog[0]);
    await storage.setSource({ key, url: "https://example.org/video.mp4" });
    expect((await storage.source(key))?.url).toBe(
      "https://example.org/video.mp4",
    );
    await storage.setProgress({
      key,
      media: catalog[0],
      seconds: 120,
      duration: 600,
      updatedAt: 1,
    });
    expect((await storage.progress()).find((p) => p.key === key)?.seconds).toBe(
      120,
    );
  });
});
