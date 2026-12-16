import { afterEach, expect, it, vi } from "vitest";
import {
  preloadTitleLogo,
  isTitleLogoReady,
  isTitleLogoFailed,
} from "../src/components/titleLogo";

afterEach(() => vi.unstubAllGlobals());

it("shares a pending logo image and records completion and failure", () => {
  const images: { src: string; onload?: () => void; onerror?: () => void }[] =
    [];
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      onload?: () => void;
      onerror?: () => void;
      constructor() {
        images.push(this);
      }
    },
  );
  preloadTitleLogo("/pending-logo.png");
  preloadTitleLogo("/pending-logo.png");
  expect(images).toHaveLength(1);
  images[0].onload!();
  expect(isTitleLogoReady("/pending-logo.png")).toBe(true);
  preloadTitleLogo("/pending-logo.png");
  expect(images).toHaveLength(1);
  preloadTitleLogo("/broken-logo.png");
  images[1].onerror!();
  expect(isTitleLogoFailed("/broken-logo.png")).toBe(true);
  preloadTitleLogo("/broken-logo.png");
  expect(images).toHaveLength(2);
});
