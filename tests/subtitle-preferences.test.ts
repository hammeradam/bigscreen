import { expect, it } from "vitest";
import { matchSubtitleLabel } from "../src/lib/subtitlePreferences";
it("restores normalized exact labels before language aliases", () => {
  expect(matchSubtitleLabel(" English ", ["en", "ENGLISH"])).toBe("ENGLISH");
  expect(matchSubtitleLabel("English", ["Português (BR)", "eng"])).toBe("eng");
  expect(
    matchSubtitleLabel("Português (BR)", ["Português", "português (br)"]),
  ).toBe("português (br)");
});
it("does not guess an unavailable language, variant or ambiguous alias", () => {
  expect(matchSubtitleLabel("English", ["French"])).toBeUndefined();
  expect(
    matchSubtitleLabel("English (SDH)", ["English", "English (forced)"]),
  ).toBeUndefined();
  expect(matchSubtitleLabel("English", ["English (SDH)"])).toBeUndefined();
  expect(matchSubtitleLabel("English", ["en", "eng"])).toBeUndefined();
  expect(matchSubtitleLabel(null, ["English"])).toBeUndefined();
});
