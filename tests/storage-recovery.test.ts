import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { catalog } from "./fixtures/catalog";

afterEach(() => vi.restoreAllMocks());

it("retries local storage after opening the database throws synchronously", async () => {
  vi.resetModules();
  const { storage } = await import("../src/lib/storage");
  const opening = vi.spyOn(indexedDB, "open").mockImplementationOnce(() => {
    throw new DOMException(
      "Storage is temporarily unavailable",
      "SecurityError",
    );
  });
  await expect(storage.save(catalog[0])).rejects.toMatchObject({
    name: "SecurityError",
  });
  opening.mockRestore();

  await storage.save(catalog[0]);
  expect(await storage.saved()).toContainEqual(catalog[0]);
});
