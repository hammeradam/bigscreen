import { describe, expect, it } from "vitest";
import {
  catalogKeys,
  isCatalogTabQuery,
} from "../src/features/catalog/queries";

describe("catalog tab keys", () => {
  it("matches only buffered browse and search entries", () => {
    expect(
      isCatalogTabQuery({ queryKey: ["catalog", "scope", "en-US", "browse"] }),
    ).toBe(true);
    expect(
      isCatalogTabQuery({ queryKey: ["catalog", "scope", "en-US", "search"] }),
    ).toBe(true);
    expect(
      isCatalogTabQuery({ queryKey: ["catalog", "scope", "en-US", "home"] }),
    ).toBe(false);
    expect(isCatalogTabQuery({ queryKey: ["library", "saved"] })).toBe(false);
  });
  it("exposes the catalog root for invalidate/remove calls", () => {
    expect(catalogKeys.root).toEqual(["catalog"]);
  });
});
