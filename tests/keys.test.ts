import { describe, expect, it } from "vitest";
import {
  isArrowKey,
  isBackKey,
  isNavigationKey,
  isTextEntry,
} from "../src/lib/keys";

const key = (name: string, keyCode: number) => ({ key: name, keyCode });
describe("keyboard policy", () => {
  it("treats the browser and Tizen return keys as Back", () => {
    for (const name of ["Escape", "Unidentified", ""]) {
      expect(isBackKey(key(name, 10009))).toBe(true);
      expect(isBackKey(key(name, 461))).toBe(true);
      expect(isBackKey(key(name, 413))).toBe(true);
    }
    expect(isBackKey(key("Escape", 27))).toBe(true);
    expect(isBackKey(key("Enter", 13))).toBe(false);
    expect(isBackKey(key("ArrowLeft", 37))).toBe(false);
  });
  it("recognizes arrow names and navigation key codes", () => {
    expect(isArrowKey("ArrowLeft")).toBe(true);
    expect(isArrowKey("ArrowRight")).toBe(true);
    expect(isArrowKey("Left")).toBe(false);
    for (const name of ["ArrowUp", "ArrowDown", "Enter", "Escape"]) {
      expect(isNavigationKey(key(name, 0))).toBe(true);
    }
    for (const code of [13, 37, 38, 39, 40]) {
      expect(isNavigationKey(key("Unidentified", code))).toBe(true);
    }
    expect(isNavigationKey(key("a", 65))).toBe(false);
  });
  it("recognizes text-entry elements by tag", () => {
    expect(isTextEntry({ tagName: "INPUT" })).toBe(true);
    expect(isTextEntry({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTextEntry({ tagName: "BUTTON" })).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});
