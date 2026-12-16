import { describe, expect, it } from "vitest";
import { nextFocus, type Box } from "../src/lib/remote";
const box = (id: string, x: number, y: number): Box => ({
  id,
  left: x,
  right: x + 80,
  top: y,
  bottom: y + 60,
});
describe("TV spatial navigation", () => {
  const keys = [
    box("A", 0, 0),
    box("B", 100, 0),
    box("C", 200, 0),
    box("G", 0, 80),
    box("H", 100, 80),
    box("result", 700, 0),
  ];
  it("moves within a row and preserves the column when moving down", () => {
    expect(nextFocus(keys[0], keys, "right")).toBe("B");
    expect(nextFocus(keys[1], keys, "down")).toBe("H");
  });
  it("never wraps at a directional boundary", () => {
    expect(nextFocus(keys[0], keys, "left")).toBeUndefined();
    expect(nextFocus(keys[0], keys, "up")).toBeUndefined();
  });
  it("can cross into results from the last keyboard column", () => {
    expect(nextFocus(keys[2], keys, "right")).toBe("result");
  });
  it("enters a short row below before a farther aligned row", () => {
    const toggle = box("toggle", 560, 0);
    const collection = [
      box("collection-1", 0, 120),
      box("collection-2", 200, 120),
      box("collection-3", 400, 120),
      box("similar", 560, 400),
    ];
    expect(nextFocus(toggle, [toggle, ...collection], "down")).toBe(
      "collection-3",
    );
  });
  it("still enters a single-control row below an unaligned toggle", () => {
    const toggle = box("toggle", 560, 0);
    const collection = [box("collection-1", 0, 120), box("similar", 560, 500)];
    expect(nextFocus(toggle, [toggle, ...collection], "down")).toBe(
      "collection-1",
    );
  });
});
